// Product data
const productData = {
    tops: [
        { id: 'casual-tee', name: 'Premium Cotton T-Shirt', price: '$29.99', icon: 'fas fa-tshirt', description: 'Soft, comfortable cotton tee perfect for daily wear' },
        // ... more products
    ],
    // ... other categories
};

// Global variables
let currentCategory = 'tops';
let currentColor = 'black';
let currentSize = 'S';
let selectedProduct = null;
let uploadedFiles = {
    front: null,
    back: null,
    side: null,
    video: null
};

// Page Management
function showPage(pageId) {
    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
    });
    document.getElementById(pageId).classList.add('active');
    window.scrollTo(0, 0);
}

// Initialize
document.addEventListener('DOMContentLoaded', function() {
    initializeUploadPage();
    initializeVirtualTryOnPage();
    initializeAnimations();
});

// Animation functions
function initializeAnimations() {
    const observerOptions = {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
            }
        });
    }, observerOptions);

    document.querySelectorAll('.fade-in').forEach(el => {
        observer.observe(el);
    });

    // Team card hover effects
    const teamCards = document.querySelectorAll('.team-card');
    teamCards.forEach(card => {
        card.addEventListener('mouseenter', function() {
            this.style.transform = 'translateY(-10px) scale(1.02)';
        });
        
        card.addEventListener('mouseleave', function() {
            this.style.transform = 'translateY(0) scale(1)';
        });
    });
}