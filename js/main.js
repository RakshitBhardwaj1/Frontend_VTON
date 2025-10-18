// ===========================
// GLOBAL VARIABLES
// ===========================
let uploadedFiles = {
  front: null,
  back: null,
  side: null,
  video: null
};

let currentUploadId = null;
let selectedProduct = null;
let photoArray = [];

// ===========================
// INITIALIZATION
// ===========================
document.addEventListener('DOMContentLoaded', () => {
  console.log('StyleVision initialized');

  document.body.style.paddingTop = '70px';

  checkAuth();
  initializeAuth();
  initializeUpload();
  initializeAnimations();

  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('page')) showPage(urlParams.get('page'));
});

// ===========================
// PAGE MANAGEMENT
// ===========================
// SPA page switcher (safe, global)
if (!window.__navGuard) {
  window.__navGuard = {
    lockUntil: 0,
    lastPage: null
  };
}

function showPage(pageId) {
  console.log('[showPage] requested ->', pageId, 'time:', new Date().toISOString());

  // If a recent navigation to virtual-tryon happened, block immediate redirect to 'home'
  const now = Date.now();
  if (pageId === 'home' && window.__navGuard.lockUntil > now) {
    console.warn('[showPage] blocked automatic redirect to home (navGuard active). Caller stack:\n', new Error().stack);
    // keep current active page visible
    return;
  }

  // Normal page switching logic
  document.querySelectorAll('.page').forEach(p => { p.classList.remove('active'); p.style.display = 'none'; });
  const target = document.getElementById(pageId);
  if (target) {
    target.style.display = 'block';
    target.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.__navGuard.lastPage = pageId;

    // If navigating to virtual-tryon, enable a short lock to prevent instant fallback redirects
    if (pageId === 'virtual-tryon') {
      window.__navGuard.lockUntil = Date.now() + 3000; // block redirects to 'home' for 3s
      console.log('[showPage] navGuard set until', new Date(window.__navGuard.lockUntil).toISOString());
      // initialize try-on if available
      if (typeof initializeVirtualTryOnPage === 'function') {
        try { initializeVirtualTryOnPage(); } catch (err) { console.error(err); }
      }
      if (typeof loadProducts === 'function') {
        try { loadProducts(); } catch (err) { console.error(err); }
      }
    }
    return;
  }

  console.error('[showPage] target not found:', pageId);
  if (typeof showNotification === 'function') showNotification('Page not found', 'error');
}

// expose globally in case inline onclicks call it
window.showPage = showPage;

// ===========================
// NAV LOCK HELPER (new)
// ===========================
function setNavLock(ms = 3000) {
  if (!window.__navGuard) window.__navGuard = { lockUntil: 0, lastPage: null };
  window.__navGuard.lockUntil = Date.now() + ms;
  console.log('[navLock] set until', new Date(window.__navGuard.lockUntil).toISOString());
}

// Continue button handler (prevents full navigation)
function continueToTryon(e) {
  if (e && typeof e.preventDefault === 'function') {
    e.preventDefault();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
  }

  // persist selected choices (optional)
  const selectedSizeEl = document.querySelector('.size-card.selected, .size-option.selected');
  if (selectedSizeEl && selectedSizeEl.dataset.size) {
    localStorage.setItem('recommendedSize', selectedSizeEl.dataset.size);
  }
  const selectedCatEl = document.querySelector('.category-card.selected, .style-category-card.selected');
  if (selectedCatEl && selectedCatEl.dataset.category) {
    localStorage.setItem('recommendedCategory', selectedCatEl.dataset.category);
  }

  // lock automatic redirects to 'home' for 60s to avoid stray fallback navigation
  setNavLock(60000);

  // navigate within SPA
  showPage('virtual-tryon');
}
// expose globally (overrides inline)
window.continueToTryon = continueToTryon;

// ===========================
// AUTHENTICATION
// ===========================
function updateAuthUI(user) {
  const authLink = document.getElementById('authLink');
  if (!authLink) return;

  if (user) {
    authLink.innerHTML = `<i class="fas fa-user-circle me-2"></i>${user.name}`;
    authLink.onclick = () => {
      if (confirm('Do you want to logout?')) handleLogout();
    };
  } else {
    authLink.innerHTML = 'Login';
    authLink.onclick = () => showPage('login');
  }
}

async function checkAuth() {
  if (api.isAuthenticated()) {
    try {
      const result = await api.getCurrentUser();
      updateAuthUI(result.user);
    } catch (error) {
      console.log('Session expired:', error);
      api.logout();
      updateAuthUI(null);
    }
  }
}

function handleLogout() {
  api.logout();
  updateAuthUI(null);
  showPage('home');
  showNotification('Logged out successfully', 'success');
}

function initializeAuth() {
  // Login
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    if (!email || !password) {
        showNotification('Please fill in all fields', 'warning');
        return;
    }

    const submitBtn = e.target.querySelector('button[type="submit"]');
    const originalHtml = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Signing in...';
    submitBtn.disabled = true;

    try {
        const result = await api.login({ email, password });
        // result should contain token + user
        if (result && result.token) {
            showNotification('Login successful', 'success');
            updateAuthUI(result.user || JSON.parse(localStorage.getItem('currentUser')));
            // redirect to upload page (SPA)
            setTimeout(() => showPage('upload'), 300);
            return;
        }
        // if server returned success:false or missing token
        throw new Error(result.message || 'Invalid login response');
    } catch (err) {
        console.error('Login error:', err);
        showNotification(err.message || 'Login failed. Please try again.', 'error');
    } finally {
        submitBtn.innerHTML = originalHtml;
        submitBtn.disabled = false;
    }
});

  // Register
  const registerForm = document.getElementById('registerForm');
  if (registerForm) {
    registerForm.addEventListener('submit', async e => {
      e.preventDefault();

      const name = document.getElementById('registerName').value.trim();
      const email = document.getElementById('registerEmail').value.trim();
      const password = document.getElementById('registerPassword').value;

      if (!name || !email || !password) {
        showNotification('Please fill in all fields', 'warning');
        return;
      }
      if (password.length < 6) {
        showNotification('Password must be at least 6 characters', 'warning');
        return;
      }

      const submitBtn = registerForm.querySelector('button[type="submit"]');
      const originalText = submitBtn.innerHTML;
      submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Creating account...';
      submitBtn.disabled = true;

      try {
        const result = await api.register({ name, email, password });
        updateAuthUI(result.user);
        registerForm.reset();
        showNotification('Account created successfully! Redirecting...', 'success');
        setTimeout(() => showPage('upload'), 1500);
      } catch (error) {
        showNotification(error.message || 'Registration failed. Please try again.', 'error');
      } finally {
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
      }
    });
  }
}

// ===========================
// UPLOAD MANAGEMENT
// ===========================
function initializeUpload() {
  const uploadOptions = document.getElementById('uploadOptions');
  const photoUploadSection = document.getElementById('photoUploadSection');
  const photoOption = document.getElementById('photoOption');
  const videoOption = document.getElementById('videoOption');
  const backToOptions = document.getElementById('backToOptions');
  const progressContainer = document.getElementById('progressContainer');
  const progressBar = document.getElementById('progressBar');
  const progressText = document.getElementById('progressText');
  const recommendationsSection = document.getElementById('recommendationsSection');
  const continueBtn = document.getElementById('continueBtn');

  if (photoOption) {
    photoOption.addEventListener('click', () => {
      uploadOptions.style.display = 'none';
      photoUploadSection.style.display = 'block';
    });
  }

  if (videoOption) {
    videoOption.addEventListener('click', () => {
      showNotification('Video upload coming soon!', 'info');
    });
  }

  if (backToOptions) {
    backToOptions.addEventListener('click', () => {
      photoUploadSection.style.display = 'none';
      uploadOptions.style.display = 'block';
    });
  }

  ['front', 'back', 'side'].forEach(type => {
    const input = document.getElementById(`${type}Input`);
    const zone = document.getElementById(`${type}Zone`);

    if (input && zone) {
      input.addEventListener('change', e => {
        if (e.target.files[0]) handlePhotoUpload(type, e.target.files[0], zone);
      });

      zone.addEventListener('dragover', e => { e.preventDefault(); zone.style.borderColor = '#764ba2'; zone.style.transform = 'scale(1.02)'; });
      zone.addEventListener('dragleave', e => { e.preventDefault(); zone.style.borderColor = '#6366f1'; zone.style.transform = 'scale(1)'; });
      zone.addEventListener('drop', e => {
        e.preventDefault();
        zone.style.borderColor = '#6366f1';
        zone.style.transform = 'scale(1)';
        const file = e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) handlePhotoUpload(type, file, zone);
        else showNotification('Please upload an image file', 'warning');
      });
    }
  });

  if (continueBtn) {
    continueBtn.addEventListener('click', async function () {
      if (!this.classList.contains('enabled')) {
        showNotification('Please upload at least 2 photos', 'warning');
        return;
      }
      this.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Processing...';
      this.disabled = true;

      try {
        const formData = new FormData();
        formData.append('front', document.getElementById('frontInput').files[0]);
        formData.append('back', document.getElementById('backInput').files[0]);
        formData.append('side', document.getElementById('sideInput').files[0]);
        // if video present:
        // formData.append('video', document.getElementById('videoInput').files[0]);

        progressContainer.style.display = 'block';
        let progress = 0;
        const progressInterval = setInterval(() => {
          progress += 10;
          if (progress <= 90) {
            progressBar.style.width = `${progress}%`;
            progressText.textContent = `${progress}%`;
          }
        }, 200);

        const result = await api.uploadFiles(formData);

        clearInterval(progressInterval);
        progressBar.style.width = '100%';
        progressText.textContent = '100%';

        currentUploadId = result.upload._id;
        localStorage.setItem('currentUploadId', currentUploadId);

        photoArray = [];
        if (result.upload.files.front) photoArray.push(result.upload.files.front.url);
        if (result.upload.files.side) photoArray.push(result.upload.files.side.url);
        if (result.upload.files.back) photoArray.push(result.upload.files.back.url);
        localStorage.setItem('uploadedPhotos', JSON.stringify(photoArray));

        showNotification('Photos uploaded successfully!', 'success');

        setTimeout(() => {
          progressContainer.style.display = 'none';
          // prevent any immediate fallback redirect to home after upload
          setNavLock(60000);
          showPage('virtual-tryon');
        }, 1000);
      } catch (error) {
        console.error('Upload error:', error);
        showNotification(error.message || 'Upload failed. Please try again.', 'error');
        this.innerHTML = '<i class="fas fa-magic me-2"></i>Continue to Virtual Try-On';
        this.disabled = false;
        progressContainer.style.display = 'none';
      }
    });
  }
}

function handlePhotoUpload(type, file, zone) {
  uploadedFiles[type] = file;
  zone.classList.add('uploaded');
  const icon = zone.querySelector('.upload-icon i');
  const text = zone.querySelector('.upload-text');
  const subtitle = zone.querySelector('.upload-subtitle');

  icon.className = 'fas fa-check-circle';
  text.textContent = 'Photo Uploaded ✓';
  subtitle.textContent = 'Click to change';

  const reader = new FileReader();
  reader.onload = e => {
    zone.style.backgroundImage = `url(${e.target.result})`;
    zone.style.backgroundSize = 'cover';
    zone.style.backgroundPosition = 'center';
    icon.style.display = 'none';
  };
  reader.readAsDataURL(file);

  checkAllUploads();
}

function checkAllUploads() {
  const photoCount = ['front', 'back', 'side'].filter(type => uploadedFiles[type]).length;
  if (photoCount >= 2) {
    const recommendationsSection = document.getElementById('recommendationsSection');
    if (recommendationsSection) recommendationsSection.style.display = 'block';
    enableContinueButton();
  }
}

function enableContinueButton() {
  const continueBtn = document.getElementById('continueBtn');
  if (continueBtn) {
    continueBtn.classList.add('enabled');
    continueBtn.disabled = false;
  }
}

// ===========================
// PRODUCTS & TRY-ON
// ===========================
// --- local product data (fallback) ---
const productData = {
    tops: [
        { id: 'casual-tee', name: 'Premium Cotton T-Shirt', price: '$29.99', icon: 'fas fa-tshirt', description: 'Soft, comfortable cotton tee perfect for daily wear' },
        { id: 'polo-shirt', name: 'Classic Polo Shirt', price: '$39.99', icon: 'fas fa-user-tie', description: 'Elegant polo shirt for smart-casual occasions' },
        { id: 'hoodie', name: 'Cozy Hoodie', price: '$49.99', icon: 'fas fa-user-ninja', description: 'Warm and stylish hoodie for cooler days' },
        { id: 'blouse', name: 'Elegant Blouse', price: '$45.99', icon: 'fas fa-female', description: 'Professional blouse perfect for office wear' }
    ],
    bottoms: [
        { id: 'jeans', name: 'Premium Denim Jeans', price: '$69.99', icon: 'fas fa-user-tie', description: 'High-quality denim with perfect fit' },
        { id: 'chinos', name: 'Classic Chinos', price: '$55.99', icon: 'fas fa-user-tie', description: 'Versatile chinos for any occasion' },
        { id: 'leggings', name: 'Athletic Leggings', price: '$34.99', icon: 'fas fa-female', description: 'Comfortable leggings for active lifestyle' },
        { id: 'shorts', name: 'Casual Shorts', price: '$39.99', icon: 'fas fa-user-tie', description: 'Comfortable shorts for casual wear' }
    ],
    dresses: [
        { id: 'summer-dress', name: 'Summer Floral Dress', price: '$59.99', icon: 'fas fa-female', description: 'Light and breezy dress perfect for summer' },
        { id: 'cocktail-dress', name: 'Cocktail Dress', price: '$89.99', icon: 'fas fa-female', description: 'Elegant dress for special occasions' },
        { id: 'casual-dress', name: 'Casual Day Dress', price: '$49.99', icon: 'fas fa-female', description: 'Comfortable dress for everyday wear' },
        { id: 'formal-dress', name: 'Formal Evening Dress', price: '$129.99', icon: 'fas fa-female', description: 'Sophisticated dress for formal events' }
    ],
    jackets: [
        { id: 'leather-jacket', name: 'Genuine Leather Jacket', price: '$199.99', icon: 'fas fa-coat-arms', description: 'Classic leather jacket for edgy style' },
        { id: 'blazer', name: 'Business Blazer', price: '$89.99', icon: 'fas fa-user-tie', description: 'Professional blazer for business meetings' },
        { id: 'denim-jacket', name: 'Vintage Denim Jacket', price: '$79.99', icon: 'fas fa-coat-arms', description: 'Timeless denim jacket for casual style' },
        { id: 'bomber-jacket', name: 'Modern Bomber Jacket', price: '$95.99', icon: 'fas fa-coat-arms', description: 'Trendy bomber jacket for street style' }
    ]
};

// --- load products and render into productGrid ---
async function loadProducts() {
  const productGrid = document.getElementById('productGrid');
  const productRecommendations = document.getElementById('productRecommendations');
  const styleOptionsSection = document.getElementById('styleOptionsSection');

  if (!productGrid) return;

  // show recommendations container
  if (productRecommendations) productRecommendations.style.display = 'block';
  if (styleOptionsSection) styleOptionsSection.style.display = 'none';

  productGrid.innerHTML = '<div class="text-center"><i class="fas fa-spinner fa-spin fa-3x text-primary"></i><p class="mt-3">Loading products...</p></div>';

  try {
    // prefer API if available
    let products = [];
    if (typeof api !== 'undefined' && typeof api.getRecommendations === 'function') {
      const res = await api.getRecommendations();
      products = (res && (res.products || res.items)) || [];
    }

    // determine category priority:
    // - explicit UI selection (.style-category-card.selected or localStorage)
    // - if side photo uploaded => bottoms
    // - if back photo uploaded => jackets
    // - fallback to tops
    let selectedCategory = null;
    const sel = document.querySelector('.style-category-card.selected, .category-card.selected');
    if (sel && sel.dataset && sel.dataset.category) selectedCategory = sel.dataset.category;
    if (!selectedCategory) selectedCategory = localStorage.getItem('recommendedCategory');

    // uploadedFiles (global) used to influence category
    if (!selectedCategory) {
      if (window.uploadedFiles && uploadedFiles.side) selectedCategory = 'bottoms';
      else if (window.uploadedFiles && uploadedFiles.back) selectedCategory = 'jackets';
      else selectedCategory = 'tops';
    }

    // if no API products or empty, use productData mapping
    if (!products || products.length === 0) {
      products = productData[selectedCategory] || productData.tops;
    } else {
      // if API returned items filter by category key if available
      products = products.filter(p => {
        if (!p.category) return true;
        return p.category === selectedCategory || p.category === selectedCategory.slice(0, -1); // simple match
      });
      if (products.length === 0) products = productData[selectedCategory] || productData.tops;
    }

    // render grid
    productGrid.innerHTML = '';
    products.forEach(product => {
      const card = document.createElement('div');
      card.className = 'product-card';
      card.innerHTML = `
        <div class="product-image">
          <i class="${product.icon || 'fas fa-tshirt'} fa-3x"></i>
        </div>
        <div class="product-name">${product.name}</div>
        <div class="product-price">${product.price || ''}</div>
        <div class="product-description">${product.description || ''}</div>
        <button class="btn viton-btn tryon-btn" data-id="${product.id}" data-name="${product.name}">
          <i class="fas fa-magic me-2"></i>Try On with VITON
        </button>
      `;
      productGrid.appendChild(card);
    });

    // attach try-on handlers
    document.querySelectorAll('.tryon-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = btn.dataset.id;
        const name = btn.dataset.name;
        if (typeof tryOnProduct === 'function') tryOnProduct(id, name);
        else {
          // fallback: show vitonResult
          document.getElementById('productRecommendations').style.display = 'none';
          document.getElementById('vitonResult').style.display = 'block';
          if (document.getElementById('selectedItemName')) document.getElementById('selectedItemName').textContent = name || '';
        }
      });
    });

    // if none rendered
    if (productGrid.children.length === 0) {
      productGrid.innerHTML = `
        <div class="col-12 text-center">
          <i class="fas fa-box-open fa-4x text-muted mb-3"></i>
          <p class="text-muted">No products available. Please check back later.</p>
        </div>
      `;
    }
  } catch (err) {
    console.error('loadProducts error', err);
    productGrid.innerHTML = `<div class="col-12 text-center text-danger">Failed to load products.</div>`;
  }
}

// expose globally
window.loadProducts = loadProducts;

function setup3DViewer(imageUrls) {
  const container = document.getElementById('vitonResult');
  container.innerHTML = '';
  const width = container.clientWidth;
  const height = 400;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
  const renderer = new THREE.WebGLRenderer({ alpha: true });
  renderer.setSize(width, height);
  container.appendChild(renderer.domElement);

  const geometry = new THREE.BoxGeometry(2, 3, 1);
  const materials = imageUrls.map(url => new THREE.MeshBasicMaterial({ map: new THREE.TextureLoader().load(url) }));
  const cube = new THREE.Mesh(geometry, materials);
  scene.add(cube);

  camera.position.z = 5;

  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') cube.rotation.y -= 0.1;
    if (e.key === 'ArrowRight') cube.rotation.y += 0.1;
  });

  (function animate() {
    requestAnimationFrame(animate);
    renderer.render(scene, camera);
  })();
}

function showVirtualTryOn(productId, productName) {
  selectedProduct = productId;
  const photosJson = localStorage.getItem('uploadedPhotos');
  photoArray = photosJson ? JSON.parse(photosJson) : [];
  if (photoArray.length < 3) {
    showNotification('Please upload front, side and back photos for 3D view.', 'warning');
    showPage('upload');
    return;
  }
  document.getElementById('productGrid').style.display = 'none';
  const vitonResult = document.getElementById('vitonResult');
  vitonResult.style.display = 'block';
  document.getElementById('selectedItemName').textContent = productName;
  setup3DViewer([photoArray[0], photoArray[1], photoArray[2], photoArray[1]]);
}

// ===========================
// SAVE LOOK AND MANAGE LOOKS
// ===========================
async function saveLook(event) {
  const saveBtn = event.target;
  const originalHTML = saveBtn.innerHTML;
  saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Saving...';
  saveBtn.disabled = true;

  try {
    const uploadId = localStorage.getItem('currentUploadId');

    if (!uploadId) throw new Error('No upload found. Please upload photos first.');

    const lookData = {
      productId: selectedProduct,
      uploadId,
      selectedColor: 'default',
      selectedSize: 'M',
      tryOnResult: {
        beforeImage: photoArray[0] || '',
        afterImage: photoArray[0] || '',
        confidence: 0.95
      },
      notes: 'Saved from virtual try-on'
    };

    await api.saveLook(lookData);
    showNotification('Look saved successfully!', 'success');
  } catch (error) {
    showNotification(error.message || 'Failed to save look', 'error');
  } finally {
    saveBtn.innerHTML = originalHTML;
    saveBtn.disabled = false;
  }
}

async function loadSavedLooks() {
  const container = document.getElementById('savedLooksContainer');
  if (!container) return;

  container.innerHTML = `
    <div class="upload-container">
      <h1 class="page-title">Saved Looks</h1>
      <div class="text-center">
        <i class="fas fa-spinner fa-spin fa-3x text-primary"></i>
        <p class="mt-3">Loading your saved looks...</p>
      </div>
    </div>
  `;

  try {
    const result = await api.getSavedLooks();
    const looks = result.savedLooks || [];

    if (looks.length === 0) {
      container.innerHTML = `
        <div class="upload-container">
          <h1 class="page-title">Saved Looks</h1>
          <div class="text-center">
            <i class="fas fa-heart-broken fa-4x text-muted mb-3"></i>
            <p class="text-muted">No saved looks yet. Try on some clothes and save your favorites!</p>
            <button class="btn viton-btn mt-3" onclick="showPage('upload')">
              <i class="fas fa-camera me-2"></i>Start Virtual Try-On
            </button>
          </div>
        </div>
      `;
      return;
    }

    let looksHTML = `
      <div class="upload-container">
        <h1 class="page-title">Saved Looks</h1>
        <p class="page-subtitle">Your saved virtual try-on collection</p>
        <div class="product-grid">
    `;

    looks.forEach(look => {
      looksHTML += `
        <div class="product-card">
          <div class="product-image" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); height: 200px; border-radius: 15px; display: flex; align-items: center; justify-content: center;">
            <i class="fas fa-heart fa-4x text-white"></i>
          </div>
          <div class="product-name">${look.product.name}</div>
          <div class="product-price">$${look.product.price}</div>
          <p class="text-muted small">Size: ${look.selectedSize} | Color: ${look.selectedColor}</p>
          <button class="btn btn-danger w-100" onclick="deleteSavedLook('${look._id}')">
            <i class="fas fa-trash me-2"></i>Delete
          </button>
        </div>
      `;
    });

    looksHTML += '</div></div>';
    container.innerHTML = looksHTML;
  } catch (error) {
    container.innerHTML = `
      <div class="upload-container">
        <h1 class="page-title">Saved Looks</h1>
        <div class="text-center">
          <i class="fas fa-exclamation-circle fa-4x text-danger mb-3"></i>
          <p class="text-danger">Failed to load saved looks</p>
          <button class="btn viton-btn" onclick="loadSavedLooks()">Try Again</button>
        </div>
      </div>
    `;
  }
}

async function deleteSavedLook(lookId) {
  if (!confirm('Are you sure you want to delete this look?')) return;

  try {
    await api.deleteLook(lookId);
    showNotification('Look deleted successfully', 'success');
    loadSavedLooks();
  } catch (error) {
    showNotification('Failed to delete look', 'error');
  }
}

// ===========================
// NOTIFICATIONS
// ===========================
function showNotification(message, type = 'info') {
  const existing = document.querySelector('.custom-notification');
  if (existing) existing.remove();

  const notification = document.createElement('div');
  notification.className = `custom-notification notification-${type}`;

  const icons = {
    success: 'check-circle',
    error: 'exclamation-circle',
    warning: 'exclamation-triangle',
    info: 'info-circle'
  };

  notification.innerHTML = `
    <i class="fas fa-${icons[type]} me-2"></i>
    <span>${message}</span>
  `;

  document.body.appendChild(notification);

  setTimeout(() => notification.classList.add('show'), 100);
  setTimeout(() => {
    notification.classList.remove('show');
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

// ===========================
// ANIMATIONS
// ===========================
function initializeAnimations() {
  const observerOptions = {
    threshold: 0.1,
    rootMargin: '0px 0px -50px 0px'
  };

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
      }
    });
  }, observerOptions);

  document.querySelectorAll('.fade-in').forEach(el => observer.observe(el));
}

async function sendUploads() {
  try {
    const formData = new FormData();
    if (uploadedFiles.front) formData.append('front', uploadedFiles.front);
    if (uploadedFiles.back) formData.append('back', uploadedFiles.back);
    if (uploadedFiles.side) formData.append('side', uploadedFiles.side);
    if (uploadedFiles.video) formData.append('video', uploadedFiles.video);

    const token = localStorage.getItem('authToken');
    const res = await fetch(`${API_BASE_URL}/upload`, {
      method: 'POST',
      headers: {
        Authorization: token ? `Bearer ${token}` : ''
        // DO NOT set Content-Type for FormData
      },
      body: formData
    });

    const data = await res.json();
    if (!res.ok) {
      showNotification(data.message || 'Upload failed', 'error');
      return;
    }

    showNotification('Files uploaded successfully', 'success');

    // Redirect based on backend hint (SPA)
    const target = data.redirectTo || 'virtual-tryon';
    // If your SPA uses showPage(pageId):
    if (typeof showPage === 'function') {
      showPage(target);
    } else {
      // fallback: navigate to a path (if you have routes)
      window.location.href = `/${target}`;
    }

    // Optionally keep the returned upload object in localStorage for try-on
    if (data.upload) {
      localStorage.setItem('lastUpload', JSON.stringify(data.upload));
    }
  } catch (err) {
    console.error('Upload failed:', err);
    showNotification(err.message || 'Upload failed', 'error');
  }
}

// safe attach for sizeRecBtn (won't throw if element missing)
const sizeRecBtn = document.getElementById('sizeRecBtn');
if (sizeRecBtn) {
  sizeRecBtn.addEventListener('click', (e) => {
    e.preventDefault();
    if (typeof showPage === 'function') {
      showPage('virtual-tryon');
    } else {
      window.location.href = '/virtual-tryon';
    }
  });
}

// ensure recommendation handlers are attached on DOM ready (in case panel is already visible)
document.addEventListener('DOMContentLoaded', () => {
  if (typeof attachRecommendationHandlers === 'function') attachRecommendationHandlers();
});

// --- Recommendations / Size UI handlers ---
document.addEventListener('DOMContentLoaded', () => {
  const showRecBtn = document.getElementById('showRecommendationsBtn');
  if (showRecBtn) {
    showRecBtn.addEventListener('click', (e) => {
      e.preventDefault();
      showRecommendations();
    });
  }

  const continueBtn = document.getElementById('continueBtn');
  if (continueBtn) {
    continueBtn.addEventListener('click', (e) => {
      e.preventDefault();
      showPage('virtual-tryon');
    });
  }

  document.addEventListener('click', (e) => {
    const cat = e.target.closest('.category-card');
    if (cat) {
      document.querySelectorAll('.category-card').forEach(c => c.classList.remove('selected'));
      cat.classList.add('selected');
      selectedProduct = cat.dataset.category || null;
    }

    const size = e.target.closest('.size-card');
    if (size) {
      document.querySelectorAll('.size-card').forEach(s => s.classList.remove('selected'));
      size.classList.add('selected');
      const recommended = document.getElementById('recommendedSize');
      if (recommended) recommended.textContent = size.dataset.size || '';
    }
  });
});

function showRecommendations() {
  const uploadOptions = document.getElementById('uploadOptions');
  const photoUploadSection = document.getElementById('photoUploadSection');
  const progressContainer = document.getElementById('progressContainer');
  const recommendationsSection = document.getElementById('recommendationsSection');

  if (uploadOptions) uploadOptions.style.display = 'none';
  if (photoUploadSection) photoUploadSection.style.display = 'none';
  if (progressContainer) progressContainer.style.display = 'none';
  if (recommendationsSection) {
    recommendationsSection.style.display = 'block';
    recommendationsSection.scrollIntoView({ behavior: 'smooth' });
  }

  const sel = document.querySelector('.size-card.selected') || document.querySelector('.size-card[data-size="S"]');
  if (sel) {
    sel.classList.add('selected');
    const recommended = document.getElementById('recommendedSize');
    if (recommended) recommended.textContent = sel.dataset.size || sel.textContent || '';
  }

  // ensure click handlers are attached (works if elements are inserted/visible dynamically)
  attachRecommendationHandlers();
}

// --- add this helper at end of file (or near other helpers) ---
function attachRecommendationHandlers() {
  // category cards
  document.querySelectorAll('.category-card').forEach(card => {
    if (card.dataset.bound === '1') return;
    card.addEventListener('click', () => {
      document.querySelectorAll('.category-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedProduct = card.dataset.category || null;
    });
    card.dataset.bound = '1';
  });

  // size cards
  document.querySelectorAll('.size-card').forEach(size => {
    if (size.dataset.bound === '1') return;
    size.addEventListener('click', () => {
      document.querySelectorAll('.size-card').forEach(s => s.classList.remove('selected'));
      size.classList.add('selected');
      const recommended = document.getElementById('recommendedSize');
      if (recommended) recommended.textContent = size.dataset.size || '';
    });
    size.dataset.bound = '1';
  });
}

(function attachContinueToTryon() {
  const continueBtn = document.getElementById('continueBtn');
  if (!continueBtn) return;
  continueBtn.type = 'button';
  continueBtn.addEventListener('click', (e) => {
    e.preventDefault();
    setNavLock(60000);
    // persist selected size/category for try-on page (if any)
    const selectedSize = document.querySelector('.size-card.selected, .size-option.selected');
    if (selectedSize && selectedSize.dataset.size) localStorage.setItem('recommendedSize', selectedSize.dataset.size);
    const selectedCat = document.querySelector('.category-card.selected, .style-category-card.selected');
    if (selectedCat && selectedCat.dataset.category) localStorage.setItem('recommendedCategory', selectedCat.dataset.category);

    // navigate SPA
    if (typeof showPage === 'function') {
      showPage('virtual-tryon');
      // give page a moment then initialize products/tryon if function exists
      setTimeout(() => { if (typeof loadProducts === 'function') loadProducts(); }, 150);
      return;
    }

    // fallback: show element directly
    document.querySelectorAll('.page').forEach(p => { p.classList.remove('active'); p.style.display = 'none'; });
    const target = document.getElementById('virtual-tryon');
    if (target) { target.style.display = 'block'; target.classList.add('active'); }
  });
})();

// attach virtual-tryon controls (save/share/back)
(function attachVitonControls() {
  document.addEventListener('click', (e) => {
    const t = e.target;

    if (t.closest && t.closest('#backToStyleBtn')) {
      e.preventDefault();
      const prod = document.getElementById('productRecommendations');
      const style = document.getElementById('styleOptionsSection');
      if (prod) prod.style.display = 'none';
      if (style) style.style.display = 'block';
      const pg = document.getElementById('productGrid');
      if (pg) pg.innerHTML = '';
      return;
    }

    if (t.closest && t.closest('#backToRecommendationsBtn')) {
      e.preventDefault();
      // go back to recommendations panel within try-on
      const viton = document.getElementById('vitonResult');
      const products = document.getElementById('productRecommendations');
      if (viton) viton.style.display = 'none';
      if (products) products.style.display = 'block';
      return;
    }

    if (t.closest && t.closest('#saveLookBtn')) {
      e.preventDefault();
      // call saveLook with synthetic event (saveLook expects event.target)
      try { saveLook(e); } catch (err) { console.error(err); }
      return;
    }

    if (t.closest && t.closest('#shareLookBtn')) {
      e.preventDefault();
      // simple share: copy current product URL or show notification (customize as needed)
      try {
        const shareData = { title: 'My VITON Result', text: 'Check my try-on result', url: window.location.href };
        if (navigator.share) { navigator.share(shareData).catch(()=>{}); }
        else { navigator.clipboard.writeText(shareData.url).then(()=> showNotification('Result link copied to clipboard','success')); }
      } catch (err) { console.error(err); showNotification('Unable to share', 'error'); }
      return;
    }
  });
})();