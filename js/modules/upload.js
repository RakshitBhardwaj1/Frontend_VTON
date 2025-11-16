// Upload management: show/hide, initialize handlers and send uploads
(function () {
  function showUploadOptions() {
    const uploadOptions = document.getElementById('uploadOptions');
    const photoUploadSection = document.getElementById('photoUploadSection');
    const recommendationsSection = document.getElementById('recommendationsSection');
    if (uploadOptions) uploadOptions.style.display = 'block';
    if (photoUploadSection) photoUploadSection.style.display = 'none';
    if (recommendationsSection) recommendationsSection.style.display = 'none';
  }

  function goToUploadConfirmation(e) {
    if (e) e.preventDefault();
    window.location.href = 'confirmation.html';
  }

  function enableContinueButton() {
    const continueBtn = document.getElementById('continueBtn');
    if (continueBtn) {
      continueBtn.classList.add('enabled');
      continueBtn.disabled = false;
    }
  }

  function checkAllUploads() {
    const photoCount = ['front', 'back', 'side'].filter(type => window.uploadedFiles[type]).length;
    if (photoCount >= 2) {
      const recommendationsSection = document.getElementById('recommendationsSection');
      if (recommendationsSection) recommendationsSection.style.display = 'block';
      enableContinueButton();

      const continueToStyleBtn = document.getElementById('continueToStyle');
      if (continueToStyleBtn) {
        const hasRecommendedSize = document.querySelector('.size-card.selected, .size-option.selected');
        const hasRecommendedCategory = document.querySelector('.category-card.selected, .style-category-card.selected');
        if (hasRecommendedSize && hasRecommendedCategory) continueToStyleBtn.style.display = 'inline-block';
      }
    }
  }

  async function handlePhotoUpload(type, file, zone) {
    if (typeof type === 'string' && !file && !zone) {
      const input = document.getElementById(`${type}Input`);
      if (input && input.files[0]) { file = input.files[0]; zone = document.getElementById(`${type}Zone`); }
    }
    if (!file || !zone) return;

    // IMMEDIATE VALIDATION: Check for single person BEFORE uploading
    console.log(`🔍 Validating ${type} image for single person...`);
    
    // Show loading state
    const icon = zone.querySelector('.upload-icon i');
    const text = zone.querySelector('.upload-text');
    const subtitle = zone.querySelector('.upload-subtitle');
    
    if (text) text.textContent = 'Validating...';
    if (icon) icon.className = 'fas fa-spinner fa-spin';
    
    try {
      // Create FormData with single image
      const formData = new FormData();
      formData.append('image', file);
      
      // Call ML service to check person count
      const response = await fetch(`${ML_SERVICE_URL}/count-people`, {
        method: 'POST',
        body: formData
      });
      
      const result = await response.json();
      console.log(`✅ Validation result for ${type}:`, result);
      
      // Check person count
      if (result.person_count === 0) {
        alert('❌ No Person Detected!\n\nPlease upload a photo where you are clearly visible.');
        if (text) text.textContent = 'Upload Photo';
        if (icon) icon.className = 'fas fa-upload';
        zone.classList.remove('uploaded');
        return;
      }
      
      if (result.person_count > 1) {
        alert(`❌ Multiple People Detected!\n\nPlease upload a photo with ONLY ONE person.\n\nDetected: ${result.person_count} people`);
        if (text) text.textContent = 'Upload Photo';
        if (icon) icon.className = 'fas fa-upload';
        zone.classList.remove('uploaded');
        return;
      }
      
      // SUCCESS: Exactly 1 person detected
      console.log(`✅ ${type} image validated: 1 person detected`);
      showNotification(`✓ ${type.charAt(0).toUpperCase() + type.slice(1)} photo validated: 1 person detected`, 'success');
      
    } catch (error) {
      console.error(`❌ Validation error for ${type}:`, error);
      alert('⚠️ Validation Service Unavailable\n\nCannot verify person count. Please ensure ML service is running.\n\nProceeding without validation...');
    }
    
    // Save the validated file
    window.uploadedFiles[type] = file;
    zone.classList.add('uploaded');

    if (icon) icon.className = 'fas fa-check-circle';
    if (text) text.textContent = 'Photo Uploaded ✓';
    if (subtitle) subtitle.textContent = 'Click to change';

    const reader = new FileReader();
    reader.onload = e => {
      zone.style.backgroundImage = `url(${e.target.result})`;
      zone.style.backgroundSize = 'cover';
      zone.style.backgroundPosition = 'center';
      if (icon) icon.style.display = 'none';
    };
    reader.readAsDataURL(file);

    const continueToStyleBtn = document.getElementById('continueToStyle');
    if (continueToStyleBtn) {
      if (window.uploadedFiles.front && window.uploadedFiles.back && window.uploadedFiles.side) continueToStyleBtn.style.display = 'inline-block';
      else continueToStyleBtn.style.display = 'none';
    }

    checkAllUploads();
  }

  async function sendUploads() {
    try {
      const formData = new FormData();
      if (window.uploadedFiles.front) formData.append('front', window.uploadedFiles.front);
      if (window.uploadedFiles.back) formData.append('back', window.uploadedFiles.back);
      if (window.uploadedFiles.side) formData.append('side', window.uploadedFiles.side);
      if (window.uploadedFiles.video) formData.append('video', window.uploadedFiles.video);

      const token = localStorage.getItem('authToken');
      const res = await fetch(`${API_BASE_URL}/upload`, {
        method: 'POST',
        headers: { Authorization: token ? `Bearer ${token}` : '' },
        body: formData
      });

      const data = await res.json();
      if (!res.ok) { showNotification(data.message || 'Upload failed', 'error'); return; }

      showNotification('Files uploaded successfully', 'success');
      const target = data.redirectTo || 'virtual-tryon';
      if (typeof showPage === 'function') showPage(target);
      else window.location.href = `/${target}`;

      if (data.upload) localStorage.setItem('lastUpload', JSON.stringify(data.upload));
    } catch (err) {
      console.error('Upload failed:', err);
      showNotification(err.message || 'Upload failed', 'error');
    }
  }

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

    if (photoOption) photoOption.addEventListener('click', () => { uploadOptions.style.display = 'none'; photoUploadSection.style.display = 'block'; });
    if (videoOption) videoOption.addEventListener('click', () => showNotification('Video upload feature is coming soon!','info'));
    if (backToOptions) backToOptions.addEventListener('click', () => { photoUploadSection.style.display = 'none'; uploadOptions.style.display = 'block'; });

    ['front','back','side'].forEach(type => {
      const input = document.getElementById(`${type}Input`);
      const zone = document.getElementById(`${type}Zone`);
      if (input && zone) {
        input.addEventListener('change', e => { if (e.target.files[0]) handlePhotoUpload(type, e.target.files[0], zone); });
        zone.addEventListener('dragover', e => { e.preventDefault(); zone.style.borderColor = '#764ba2'; zone.style.transform = 'scale(1.02)'; });
        zone.addEventListener('dragleave', e => { e.preventDefault(); zone.style.borderColor = '#6366f1'; zone.style.transform = 'scale(1)'; });
        zone.addEventListener('drop', e => {
          e.preventDefault(); zone.style.borderColor = '#6366f1'; zone.style.transform = 'scale(1)';
          const file = e.dataTransfer.files[0];
          if (file && file.type.startsWith('image/')) handlePhotoUpload(type, file, zone);
          else showNotification('Please upload an image file', 'warning');
        });
      }
    });

    if (continueBtn) {
      continueBtn.addEventListener('click', async function() {
        if (!this.classList.contains('enabled')) return showNotification('Please upload at least 2 photos','warning');
        this.textContent = 'Processing...'; this.disabled = true;
        try {
          // Step 1: Get all three files for validation
          const frontFile = document.getElementById('frontInput')?.files[0];
          const backFile = document.getElementById('backInput')?.files[0];
          const sideFile = document.getElementById('sideInput')?.files[0];

          // Check all three photos are uploaded
          if (!frontFile || !backFile || !sideFile) {
            alert('❌ All Three Photos Required!\n\nPlease upload:\n• Front photo\n• Side photo\n• Back photo\n\nAll three are required for verification.');
            showNotification('❌ All three photos (front, side, back) are required for verification', 'error');
            this.textContent = 'Continue to Choose Style';
            this.disabled = false;
            return;
          }

          console.log('📸 Files selected:');
          console.log('  - Front:', frontFile?.name, `(${(frontFile?.size / 1024).toFixed(2)} KB)`);
          console.log('  - Side:', sideFile?.name, `(${(sideFile?.size / 1024).toFixed(2)} KB)`);
          console.log('  - Back:', backFile?.name, `(${(backFile?.size / 1024).toFixed(2)} KB)`);

          progressContainer.style.display = 'block';
          progressBar.style.width = '0%';
          progressText.textContent = 'Verifying photos with AI...';

          // Step 2: ML VALIDATION - Send to Flask /verify endpoint
          const mlValidationFormData = new FormData();
          mlValidationFormData.append('front', frontFile);
          mlValidationFormData.append('side', sideFile);
          mlValidationFormData.append('back', backFile);

          console.log('🔍 Sending to ML service for validation...');
          console.log('ML_SERVICE_URL:', ML_SERVICE_URL);
          
          let mlValidation;
          try {
            mlValidation = await api.verifyPerson(mlValidationFormData);
            console.log('✅ ML response:', mlValidation);
          } catch (error) {
            console.error('❌ ML service error:', error);
            showNotification(`❌ AI Validation Error: ${error.message}. Make sure ML service is running on port 5000.`, 'error');
            this.textContent = 'Continue to Virtual Try-On';
            this.disabled = false;
            progressContainer.style.display = 'none';
            return;
          }
          
          // Step 3: Check ML validation result - STRICT validation
          if (!mlValidation) {
            alert('❌ Error: Unable to validate photos. Please try again.');
            showNotification('❌ ML service returned no response', 'error');
            this.textContent = 'Continue to Choose Style';
            this.disabled = false;
            progressContainer.style.display = 'none';
            return;
          }

          progressBar.style.width = '25%';
          
          // Check for error or fail status - BLOCK immediately
          if (mlValidation.status === 'error' || mlValidation.status === 'fail') {
            console.error('❌ Validation failed:', mlValidation.message);
            
            // Check if message contains "multiple people" or person count issues
            const msg = mlValidation.message.toLowerCase();
            if (msg.includes('people detected') || msg.includes('multiple') || msg.includes('more than') || msg.includes('2 people') || msg.includes('3 people')) {
              alert('❌ Multiple People Detected!\n\nPlease upload photos with only ONE person in each image.\n\nEach photo (front, side, back) must contain exactly one person.');
              showNotification('❌ Multiple people detected. Upload single person photos only.', 'error');
            } else if (msg.includes('no person') || msg.includes('0 people')) {
              alert('❌ No Person Detected!\n\nPlease upload clear photos where you are visible.\n\nMake sure the person is clearly visible in each photo.');
              showNotification('❌ No person detected in one or more photos.', 'error');
            } else {
              alert(`❌ Validation Failed!\n\n${mlValidation.message}\n\nPlease upload valid photos with exactly one person in each image.`);
              showNotification(`❌ ${mlValidation.message}`, 'error');
            }
            
            this.textContent = 'Continue to Choose Style';
            this.disabled = false;
            progressContainer.style.display = 'none';
            return;
          }

          // CRITICAL: Check if same_person is false - BLOCK
          if (mlValidation.same_person === false) {
            console.error('❌ Different people detected');
            const similarityPercent = (mlValidation.similarity * 100).toFixed(1);
            
            alert(`❌ Person Should Be Same!\n\nAll three photos (front, side, back) must be of the SAME person.\n\nCurrent match: ${similarityPercent}%\nRequired: Average ≥ 90% AND All pairs ≥ 85%\n\nPlease upload photos of the same person.`);
            
            showNotification(
              `❌ Different people detected (${similarityPercent}% match). All photos must be of the same person!`,
              'error'
            );
            this.textContent = 'Continue to Choose Style';
            this.disabled = false;
            progressContainer.style.display = 'none';
            return;
          }

          // Check for warning status - ask user
          if (mlValidation.status === 'warning') {
            console.warn('⚠️ Validation warning:', mlValidation.message);
            const proceed = confirm(
              `⚠️ WARNING:\n\n${mlValidation.message}\n\nDo you want to continue anyway?`
            );
            if (!proceed) {
              this.textContent = 'Continue to Virtual Try-On';
              this.disabled = false;
              progressContainer.style.display = 'none';
              return;
            }
          }

          // Step 4: Show success message
          if (mlValidation.status === 'success' && mlValidation.same_person === true) {
            console.log('✅ Validation passed - Same person verified');
            const similarityPercent = (mlValidation.similarity * 100).toFixed(1);
            showNotification(`✅ Photos verified successfully! (${similarityPercent}% match) Uploading...`, 'success');
          }

          progressBar.style.width = '50%';
          progressText.textContent = 'Uploading photos (50%)...';

          // Step 5: Upload files to backend
          const formData = new FormData();
          formData.append('front', frontFile);
          formData.append('back', backFile);
          formData.append('side', sideFile);

          let progress = 50;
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
          progressText.textContent = '100% - Upload complete!';

          window.currentUploadId = result.upload._id; 
          localStorage.setItem('currentUploadId', window.currentUploadId);
          window.photoArray = [];
          if (result.upload.files.front) window.photoArray.push(result.upload.files.front.url);
          if (result.upload.files.side) window.photoArray.push(result.upload.files.side.url);
          if (result.upload.files.back) window.photoArray.push(result.upload.files.back.url);
          localStorage.setItem('uploadedPhotos', JSON.stringify(window.photoArray));

          console.log('✅ Photos uploaded successfully!');
          showNotification('✅ Photos uploaded successfully!', 'success');
          setTimeout(() => { progressContainer.style.display = 'none'; setNavLock(60000); showPage('virtual-tryon'); }, 1500);
        } catch (error) {
          console.error('Upload error:', error);
          showNotification(`❌ Error: ${error.message || 'Upload failed. Please try again.'}`, 'error');
          this.textContent = 'Continue to Virtual Try-On'; 
          this.disabled = false; 
          progressContainer.style.display = 'none';
        }
      });
    }
  }

  // expose
  window.showUploadOptions = showUploadOptions;
  window.goToUploadConfirmation = goToUploadConfirmation;
  window.initializeUpload = initializeUpload;
  window.handlePhotoUpload = handlePhotoUpload;
  window.sendUploads = sendUploads;
  // Handler for Continue to Choose Style button - shows style options section
  window.handleContinueToStyle = function () {
    try {
      // Navigate to virtual-tryon page
      if (typeof showPage === 'function') {
        showPage('virtual-tryon');
      }
      
      // Ensure the style options section is visible (not product recommendations)
      setTimeout(() => {
        const styleOptionsSection = document.getElementById('styleOptionsSection');
        const productRecommendations = document.getElementById('productRecommendations');
        const vitonResult = document.getElementById('vitonResult');
        
        if (styleOptionsSection) styleOptionsSection.style.display = 'block';
        if (productRecommendations) productRecommendations.style.display = 'none';
        if (vitonResult) vitonResult.style.display = 'none';
      }, 100);
    } catch (e) {
      console.error('handleContinueToStyle error:', e);
    }
  };
})();
