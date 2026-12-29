(function () {
  'use strict';

  var timerEl = document.getElementById('timer');
  var typeEl = document.getElementById('segment-type');
  var nextEl = document.getElementById('next-up');
  var totalEl = document.getElementById('total-remaining');
  var startBtn = document.getElementById('start-btn');
  var pauseBtn = document.getElementById('pause-btn');
  var tbody = document.getElementById('segments-body');

  var segments = [];
  var totalSeconds = 0;
  var elapsedMs = 0;       // elapsed workout time while paused
  var runStartedAt = null; // performance.now() when the timer was last started
  var tickHandle = null;
  var currentIndex = -1;
  var lastBeepKey = null;  // "segmentIndex:secondsLeft" of the last countdown beep

  var COUNTDOWN_BEEPS = 5;
  var COUNTDOWN_FREQ = 660;   // Hz
  var TRANSITION_FREQ = 1320; // Hz, one octave higher
  var audioCtx = null;

  // Browsers only allow audio after a user gesture, so this is called from the Start click.
  function initAudio() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  }

  function beep(freq, durationSec) {
    if (!audioCtx) return;
    var now = audioCtx.currentTime;
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    // Short attack/release envelope avoids clicks.
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.5, now + 0.01);
    gain.gain.setValueAtTime(0.5, now + durationSec - 0.03);
    gain.gain.linearRampToValueAtTime(0, now + durationSec);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + durationSec);
  }

  function formatTime(seconds) {
    seconds = Math.max(0, Math.ceil(seconds));
    var m = Math.floor(seconds / 60);
    var s = seconds % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function label(seg) {
    return seg.number ? seg.type + ' ' + seg.number : seg.type;
  }

  function cssClass(seg) {
    return seg.type.toLowerCase().replace(/\s+/g, '');
  }

  function buildTable() {
    var start = 0;
    segments.forEach(function (seg, i) {
      seg.start = start;
      start += seg.duration;
      var tr = document.createElement('tr');
      tr.className = cssClass(seg);
      [i + 1, label(seg), formatTime(seg.duration), formatTime(seg.start)].forEach(function (text) {
        var td = document.createElement('td');
        td.textContent = text;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  }

  function getElapsedSeconds() {
    var ms = elapsedMs;
    if (runStartedAt !== null) ms += performance.now() - runStartedAt;
    return ms / 1000;
  }

  function findSegmentIndex(elapsed) {
    for (var i = 0; i < segments.length; i++) {
      if (elapsed < segments[i].start + segments[i].duration) return i;
    }
    return segments.length; // finished
  }

  function flashBackground() {
    document.body.classList.remove('flash');
    void document.body.offsetWidth; // restart the animation
    document.body.classList.add('flash');
  }

  function setCurrentRow(index) {
    var rows = tbody.children;
    for (var i = 0; i < rows.length; i++) {
      rows[i].classList.toggle('current', i === index);
      rows[i].classList.toggle('done', i < index);
    }
    if (rows[index]) rows[index].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function render() {
    var elapsed = getElapsedSeconds();
    var index = findSegmentIndex(elapsed);

    if (index !== currentIndex) {
      if (currentIndex !== -1) {
        flashBackground();
        beep(TRANSITION_FREQ, 0.6);
      }
      currentIndex = index;
      setCurrentRow(index);
    }

    if (index >= segments.length) {
      timerEl.textContent = '00:00';
      typeEl.textContent = 'Done!';
      typeEl.className = 'segment-type';
      nextEl.textContent = 'Great workout! Refresh for a new one.';
      totalEl.textContent = '';
      stop();
      startBtn.disabled = true;
      pauseBtn.disabled = true;
      return;
    }

    var seg = segments[index];
    var secondsLeft = Math.ceil(seg.start + seg.duration - elapsed);
    timerEl.textContent = formatTime(secondsLeft);

    // Countdown beep as the display reaches 5, 4, 3, 2, 1.
    var beepKey = index + ':' + secondsLeft;
    if (secondsLeft >= 1 && secondsLeft <= COUNTDOWN_BEEPS && beepKey !== lastBeepKey) {
      lastBeepKey = beepKey;
      beep(COUNTDOWN_FREQ, 0.15);
    }
    typeEl.textContent = seg.type;
    typeEl.className = 'segment-type ' + cssClass(seg);
    var next = segments[index + 1];
    nextEl.textContent = next ? 'Next: ' + label(next) + ' (' + formatTime(next.duration) + ')' : 'Last segment';
    totalEl.textContent = 'Workout remaining: ' + formatTime(totalSeconds - elapsed);
  }

  function start() {
    if (runStartedAt !== null) return;
    initAudio();
    runStartedAt = performance.now();
    tickHandle = setInterval(render, 100);
    startBtn.disabled = true;
    pauseBtn.disabled = false;
    startBtn.textContent = 'Resume';
    render();
  }

  function stop() {
    if (runStartedAt !== null) {
      elapsedMs += performance.now() - runStartedAt;
      runStartedAt = null;
    }
    clearInterval(tickHandle);
    tickHandle = null;
  }

  function pause() {
    stop();
    startBtn.disabled = false;
    pauseBtn.disabled = true;
    render();
  }

  startBtn.addEventListener('click', start);
  pauseBtn.addEventListener('click', pause);
  startBtn.disabled = true;

  fetch('/api/workout', { cache: 'no-store' })
    .then(function (res) { return res.json(); })
    .then(function (workout) {
      segments = workout.segments;
      totalSeconds = workout.totalSeconds;
      buildTable();
      currentIndex = 0;
      setCurrentRow(0);
      timerEl.textContent = formatTime(segments[0].duration);
      typeEl.textContent = segments[0].type;
      typeEl.className = 'segment-type ' + cssClass(segments[0]);
      nextEl.textContent = 'Press Start to begin';
      totalEl.textContent = 'Workout total: ' + formatTime(totalSeconds);
      startBtn.disabled = false;
    })
    .catch(function () {
      typeEl.textContent = 'Error loading workout';
    });
})();
