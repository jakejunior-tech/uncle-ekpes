const express = require('express');
const path = require('path');
const { getDb, saveDb } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(__dirname));

// ── DB helpers ──
function rows(sql, params) {
  const db = getDb._db;
  const stmt = db.prepare(sql);
  if (params) stmt.bind(params);
  const result = [];
  while (stmt.step()) {
    result.push(stmt.getAsObject());
  }
  stmt.free();
  return result;
}

function run(sql, params) {
  const db = getDb._db;
  db.run(sql, params);
  saveDb();
  const idResult = db.exec('SELECT last_insert_rowid()');
  return idResult.length > 0 ? idResult[0].values[0][0] : null;
}

function get(sql, params) {
  const r = rows(sql, params);
  return r.length > 0 ? r[0] : null;
}

// ── API Routes ──
app.post('/api/contact', (req, res) => {
  const { name, email, subject, message } = req.body;
  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Name, email, and message are required' });
  }
  run('INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)', [name, email, subject || '', message]);
  res.json({ success: true });
});

app.post('/api/newsletter', (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });
  try {
    run('INSERT INTO newsletter_subscribers (email) VALUES (?)', [email]);
    res.json({ success: true });
  } catch (e) {
    if (e.message && e.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Email already subscribed' });
    }
    throw e;
  }
});

app.post('/api/bookings', (req, res) => {
  const { room_type, guest_name, guest_email, guest_phone, check_in, check_out, guests } = req.body;
  if (!room_type || !guest_name || !guest_email || !check_in || !check_out) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  run(
    'INSERT INTO bookings (room_type, guest_name, guest_email, guest_phone, check_in, check_out, guests) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [room_type, guest_name, guest_email, guest_phone || '', check_in, check_out, guests || 1]
  );
  res.json({ success: true });
});

app.post('/api/reviews', (req, res) => {
  const { guest_name, guest_email, rating, review_text } = req.body;
  if (!guest_name || !rating || !review_text) {
    return res.status(400).json({ error: 'Name, rating, and review are required' });
  }
  run('INSERT INTO reviews (guest_name, guest_email, rating, review_text) VALUES (?, ?, ?, ?)',
    [guest_name, guest_email || '', Number(rating), review_text]);
  res.json({ success: true, message: 'Review submitted and pending approval' });
});

app.get('/api/reviews', (req, res) => {
  const reviews = rows(
    'SELECT id, guest_name, rating, review_text, created_at FROM reviews WHERE is_approved = 1 ORDER BY created_at DESC'
  );
  res.json(reviews);
});

// ── Admin Pages ──
const ADMIN_STYLE = [
  '*{margin:0;padding:0;box-sizing:border-box}',
  'body{font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;background:#f5f5f5;color:#333;padding:2rem}',
  'h1{margin-bottom:2rem;color:#1a1a2e}',
  '.tabs{display:flex;gap:.5rem;margin-bottom:2rem;flex-wrap:wrap}',
  '.tabs a{padding:.5rem 1.5rem;background:#fff;border-radius:4px;text-decoration:none;color:#333;font-weight:500;border:1px solid #ddd}',
  '.tabs a.active{background:#c8a96e;color:#fff;border-color:#c8a96e}',
  'table{width:100%;border-collapse:collapse;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.1)}',
  'th,td{padding:.75rem 1rem;text-align:left;border-bottom:1px solid #eee}',
  'th{background:#1a1a2e;color:#fff;font-weight:600}',
  'tr:hover{background:#f9f9f9}',
  '.badge{display:inline-block;padding:.25rem .5rem;border-radius:20px;font-size:.8rem;font-weight:500}',
  '.badge-pending{background:#fff3cd;color:#856404}',
  '.badge-approved{background:#d4edda;color:#155724}',
  '.badge-cancelled{background:#f8d7da;color:#721c24}',
  '.empty{padding:2rem;text-align:center;color:#999;background:#fff;border-radius:8px}',
  '.nav-link{display:inline-block;margin-bottom:1rem;color:#c8a96e;text-decoration:none}',
  '.nav-link:hover{text-decoration:underline}'
].join('');

function adminHTML(currentTab, tableScript) {
  const tabs = [
    { id: 'messages', label: 'Messages', url: '/admin' },
    { id: 'bookings', label: 'Bookings', url: '/admin/bookings' },
    { id: 'reviews', label: 'Reviews', url: '/admin/reviews' },
    { id: 'newsletter', label: 'Newsletter', url: '/admin/newsletter' },
  ];
  const tabLinks = tabs.map(function (t) {
    var active = t.id === currentTab ? ' class="active"' : '';
    return '<a href="' + t.url + '"' + active + '>' + t.label + '</a>';
  }).join('');

  return '<!DOCTYPE html><html><head>' +
    '<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Admin — Your Hotel Name</title><style>' + ADMIN_STYLE + '</style></head><body>' +
    '<a href="/" class="nav-link">&larr; Back to Website</a>' +
    '<h1>Admin Panel</h1>' +
    '<div class="tabs">' + tabLinks + '</div>' +
    '<div id="admin-content">Loading...</div>' +
    '<script>' +
    'function esc(s){var d=document.createElement("div");d.textContent=s;return d.innerHTML}' +
    'function badge(s){return \'<span class="badge badge-\'+s+\'">\'+s+\'</span>\'}' +
    tableScript +
    '</script></body></html>';
}

app.get('/admin', function (req, res) {
  res.send(adminHTML('messages',
    "fetch('/api/admin/messages').then(function(r){return r.json()}).then(function(data){" +
    "var c=document.getElementById('admin-content');" +
    "if(!data.length){c.innerHTML='<div class=\"empty\">No messages yet.</div>';return}" +
    "var h='<table><thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Subject</th><th>Message</th><th>Date</th></tr></thead><tbody>';" +
    "data.forEach(function(m){h+='<tr><td>'+m.id+'</td><td>'+esc(m.name)+'</td><td>'+esc(m.email)+'</td><td>'+esc(m.subject)+'</td><td>'+esc(m.message)+'</td><td>'+m.created_at+'</td></tr>'});" +
    "h+='</tbody></table>';c.innerHTML=h})"
  ));
});

app.get('/admin/bookings', function (req, res) {
  res.send(adminHTML('bookings',
    "fetch('/api/admin/bookings').then(function(r){return r.json()}).then(function(data){" +
    "var c=document.getElementById('admin-content');" +
    "if(!data.length){c.innerHTML='<div class=\"empty\">No bookings yet.</div>';return}" +
    "var h='<table><thead><tr><th>ID</th><th>Guest</th><th>Email</th><th>Room</th><th>Check In</th><th>Check Out</th><th>Guests</th><th>Status</th><th>Date</th></tr></thead><tbody>';" +
    "data.forEach(function(b){h+='<tr><td>'+b.id+'</td><td>'+esc(b.guest_name)+'</td><td>'+esc(b.guest_email)+'</td><td>'+esc(b.room_type)+'</td><td>'+b.check_in+'</td><td>'+b.check_out+'</td><td>'+b.guests+'</td><td>'+badge(b.status)+'</td><td>'+b.created_at+'</td></tr>'});" +
    "h+='</tbody></table>';c.innerHTML=h})"
  ));
});

app.get('/admin/reviews', function (req, res) {
  res.send(adminHTML('reviews',
    "fetch('/api/admin/reviews').then(function(r){return r.json()}).then(function(data){" +
    "var c=document.getElementById('admin-content');" +
    "if(!data.length){c.innerHTML='<div class=\"empty\">No reviews yet.</div>';return}" +
    "var h='<table><thead><tr><th>ID</th><th>Guest</th><th>Rating</th><th>Review</th><th>Status</th><th>Date</th><th>Action</th></tr></thead><tbody>';" +
    "data.forEach(function(r){" +
    "var stars='\\u2B50'.repeat(r.rating);" +
    "var action=r.is_approved?'':'<a href=\"/api/admin/reviews/'+r.id+'/approve\" onclick=\"return confirm(\\'Approve this review?\\')\" style=\"color:#28a745;font-weight:600;text-decoration:none\">Approve</a>';" +
    "h+='<tr><td>'+r.id+'</td><td>'+esc(r.guest_name)+'</td><td>'+stars+'</td><td>'+esc(r.review_text)+'</td><td>'+badge(r.is_approved?'approved':'pending')+'</td><td>'+r.created_at+'</td><td>'+action+'</td></tr>'});" +
    "h+='</tbody></table>';c.innerHTML=h})"
  ));
});

app.get('/admin/newsletter', function (req, res) {
  res.send(adminHTML('newsletter',
    "fetch('/api/admin/newsletter').then(function(r){return r.json()}).then(function(data){" +
    "var c=document.getElementById('admin-content');" +
    "if(!data.length){c.innerHTML='<div class=\"empty\">No subscribers yet.</div>';return}" +
    "var h='<table><thead><tr><th>ID</th><th>Email</th><th>Subscribed</th></tr></thead><tbody>';" +
    "data.forEach(function(s){h+='<tr><td>'+s.id+'</td><td>'+esc(s.email)+'</td><td>'+s.created_at+'</td></tr>'});" +
    "h+='</tbody></table>';c.innerHTML=h})"
  ));
});

// ── Admin API Routes ──
app.get('/api/admin/messages', function (req, res) {
  res.json(rows('SELECT * FROM contact_messages ORDER BY created_at DESC'));
});

app.get('/api/admin/bookings', function (req, res) {
  res.json(rows('SELECT * FROM bookings ORDER BY created_at DESC'));
});

app.get('/api/admin/reviews', function (req, res) {
  const reviews = rows('SELECT * FROM reviews ORDER BY created_at DESC');
  res.json(reviews.map(function (r) { return { ...r, is_approved: !!r.is_approved }; }));
});

app.get('/api/admin/reviews/:id/approve', function (req, res) {
  run('UPDATE reviews SET is_approved = 1 WHERE id = ?', [req.params.id]);
  res.redirect('/admin/reviews');
});

app.get('/api/admin/newsletter', function (req, res) {
  res.json(rows('SELECT * FROM newsletter_subscribers ORDER BY created_at DESC'));
});

// ── Seed fallback data on first run ──
async function seedIfEmpty() {
  const existing = rows('SELECT COUNT(*) as count FROM reviews');
  if (existing[0].count > 0) return;

  console.log('Seeding initial data...');

  const sampleReviews = [
    { guest_name: 'John Okafor', rating: 5, review_text: 'Absolutely stunning hotel! The service was impeccable and the rooms were beautiful.' },
    { guest_name: 'Sarah Adeyemi', rating: 4, review_text: 'Great experience overall. The staff were friendly and the location is perfect.' },
    { guest_name: 'Michael Obi', rating: 5, review_text: 'Best hotel I have ever stayed at. The Signature Suite is incredible.' },
  ];

  sampleReviews.forEach(function (r) {
    run('INSERT INTO reviews (guest_name, guest_email, rating, review_text, is_approved) VALUES (?, ?, ?, ?, 1)',
      [r.guest_name, '', r.rating, r.review_text]);
  });

  console.log('  Sample reviews seeded');
}

// ── Start Server ──
async function main() {
  const db = await getDb();
  getDb._db = db;

  seedIfEmpty();

  app.listen(PORT, function () {
    console.log('Server running at http://localhost:' + PORT);
    console.log('Admin panel at http://localhost:' + PORT + '/admin');
  });
}

main().catch(function (err) {
  console.error('Failed to start server:', err);
  process.exit(1);
});
