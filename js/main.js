document.addEventListener('DOMContentLoaded', function () {

  // ── Mobile Hamburger Toggle ──
  var hamburger = document.getElementById('hamburger');
  var navLinks = document.getElementById('navLinks');
  if (hamburger) {
    hamburger.addEventListener('click', function () {
      navLinks.classList.toggle('open');
    });
    document.addEventListener('click', function (e) {
      if (!hamburger.contains(e.target) && !navLinks.contains(e.target)) {
        navLinks.classList.remove('open');
      }
    });
  }

  // ── Active Nav Link ──
  var currentPath = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a').forEach(function (link) {
    link.classList.remove('active');
    if (link.getAttribute('href') === currentPath) {
      link.classList.add('active');
    }
  });

  // ── API helper ──
  function apiPost(url, data, btn, successMsg) {
    if (btn) { btn.disabled = true; btn.textContent = 'Processing...'; }
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    }).then(function (r) { return r.json(); }).then(function (result) {
      if (result.success) {
        alert(successMsg || 'Done!');
        var form = btn && btn.closest('form');
        if (form) form.reset();
      } else {
        alert(result.error || 'Something went wrong.');
      }
    }).catch(function () {
      alert('Network error. Please try again.');
    }).finally(function () {
      if (btn) { btn.disabled = false; btn.textContent = btn.getAttribute('data-original-text') || 'Submit'; }
    });
  }

  // ── Contact Form ──
  var contactForm = document.getElementById('contactForm');
  if (contactForm) {
    contactForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = contactForm.querySelector('.btn');
      var data = {
        name: document.getElementById('contactName').value,
        email: document.getElementById('contactEmail').value,
        subject: document.getElementById('contactSubject').value,
        message: document.getElementById('contactMessage').value
      };
      apiPost('/api/contact', data, btn, 'Your message has been received. We will get back to you shortly.');
    });
  }

  // ── Newsletter Form ──
  document.querySelectorAll('#newsletterForm').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('.btn');
      var email = form.querySelector('input[type="email"]').value;
      apiPost('/api/newsletter', { email: email }, btn, 'Thank you for subscribing!');
    });
  });

  // ── Booking Modal System ──
  var bookingModal = document.getElementById('bookingModal');
  var modalOverlay = document.getElementById('modalOverlay');
  var modalForm = document.getElementById('modalBookingForm');
  var modalRoomType = document.getElementById('modalRoomType');
  var modalCheckIn = document.getElementById('modalCheckIn');
  var modalCheckOut = document.getElementById('modalCheckOut');
  var modalGuests = document.getElementById('modalGuests');

  function openModal(data) {
    if (!bookingModal) return;
    if (data.room_type) modalRoomType.value = data.room_type;
    if (data.check_in) modalCheckIn.value = data.check_in;
    if (data.check_out) modalCheckOut.value = data.check_out;
    if (data.guests) modalGuests.value = data.guests;
    bookingModal.classList.add('open');
    modalOverlay.classList.add('open');
  }

  function closeModal() {
    if (!bookingModal) return;
    bookingModal.classList.remove('open');
    modalOverlay.classList.remove('open');
  }

  if (bookingModal) {
    if (modalOverlay) modalOverlay.addEventListener('click', closeModal);
    var modalClose = document.getElementById('modalClose');
    if (modalClose) modalClose.addEventListener('click', closeModal);

    modalForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = modalForm.querySelector('.btn');
      var data = {
        room_type: modalRoomType.value,
        guest_name: document.getElementById('modalName').value,
        guest_email: document.getElementById('modalEmail').value,
        guest_phone: document.getElementById('modalPhone').value,
        check_in: modalCheckIn.value,
        check_out: modalCheckOut.value,
        guests: parseInt(modalGuests.value) || 1
      };
      apiPost('/api/bookings', data, btn, 'Booking request submitted! We will confirm shortly.');
      closeModal();
    });
  }

  // ── Book Room Buttons (rooms page) ──
  document.querySelectorAll('.book-room-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      openModal({ room_type: this.getAttribute('data-room') });
    });
  });

  // ── Home Page Booking Bar (opens modal) ──
  var bookingForm = document.getElementById('bookingForm');
  if (bookingForm) {
    bookingForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var selects = bookingForm.querySelectorAll('select');
      var dates = bookingForm.querySelectorAll('input[type="date"]');
      openModal({
        room_type: selects[0].value,
        check_in: dates[0].value,
        check_out: dates[1].value,
        guests: parseInt(selects[1].value) || 1
      });
    });
  }

  // ── Review Form ──
  var reviewForm = document.getElementById('reviewForm');
  if (reviewForm) {
    reviewForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = reviewForm.querySelector('.btn');
      var ratingInput = document.querySelector('input[name="rating"]:checked');
      if (!ratingInput) { alert('Please select a rating'); return; }
      var data = {
        guest_name: document.getElementById('reviewName').value,
        guest_email: document.getElementById('reviewEmail').value,
        rating: parseInt(ratingInput.value),
        review_text: document.getElementById('reviewText').value
      };
      apiPost('/api/reviews', data, btn, 'Review submitted! It will appear after approval.');
    });
  }

  // ── Load Reviews ──
  var reviewsContainer = document.getElementById('reviewsContainer');
  if (reviewsContainer) {
    fetch('/api/reviews').then(function (r) { return r.json(); }).then(function (data) {
      if (data.length === 0) {
        reviewsContainer.innerHTML = '<p class="no-reviews">No reviews yet. Be the first!</p>';
        return;
      }
      var html = '';
      data.forEach(function (r) {
        var stars = '';
        for (var i = 0; i < r.rating; i++) stars += '\u2B50';
        html += '<div class="review-card">' +
          '<div class="review-stars">' + stars + '</div>' +
          '<p class="review-text">"' + escHtml(r.review_text) + '"</p>' +
          '<p class="review-author">\u2014 ' + escHtml(r.guest_name) + '</p>' +
          '</div>';
      });
      reviewsContainer.innerHTML = html;
    }).catch(function () {
      reviewsContainer.innerHTML = '<p class="no-reviews">Could not load reviews.</p>';
    });
  }

  function escHtml(text) {
    var d = document.createElement('div');
    d.textContent = text;
    return d.innerHTML;
  }

});
