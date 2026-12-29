'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 5000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const TOTAL_SECONDS = 45 * 60;
const WARMUP_SECONDS = 5 * 60;
const COOLDOWN_SECONDS = 5 * 60;
const SPRINT_COUNT = 12;
const SPRINT_MIN = 45;
const SPRINT_MAX = 75;

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Builds a new random workout that always totals exactly 45 minutes:
// warmup, 12 sprints separated by 11 rests, cooldown.
function generateWorkout() {
  const sprints = [];
  for (let i = 0; i < SPRINT_COUNT; i++) {
    sprints.push(randomInt(SPRINT_MIN, SPRINT_MAX));
  }
  const sprintTotal = sprints.reduce((a, b) => a + b, 0);

  const restCount = SPRINT_COUNT - 1;
  const restTotal = TOTAL_SECONDS - WARMUP_SECONDS - COOLDOWN_SECONDS - sprintTotal;
  const baseRest = Math.floor(restTotal / restCount);
  let remainder = restTotal - baseRest * restCount;

  const segments = [{ type: 'Warm Up', duration: WARMUP_SECONDS }];
  sprints.forEach((duration, i) => {
    segments.push({ type: 'Sprint', number: i + 1, duration });
    if (i < restCount) {
      const extra = remainder > 0 ? 1 : 0;
      remainder -= extra;
      segments.push({ type: 'Rest', number: i + 1, duration: baseRest + extra });
    }
  });
  segments.push({ type: 'Cool Down', duration: COOLDOWN_SECONDS });

  return { totalSeconds: TOTAL_SECONDS, segments };
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const urlPath = req.url.split('?')[0];

  if (urlPath === '/api/workout') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(generateWorkout()));
    return;
  }

  const fileName = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const filePath = path.normalize(path.join(PUBLIC_DIR, fileName));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`Spin workout timer running at http://localhost:${PORT}`);
});
