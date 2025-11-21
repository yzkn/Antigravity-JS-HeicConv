/**
 * HEIC Converter Pro - Main Application Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const browseBtn = document.querySelector('.browse-btn');
    const fileListSection = document.getElementById('file-list-section');
    const fileList = document.getElementById('file-list');
    const clearAllBtn = document.getElementById('clear-all-btn');
    const convertAllBtn = document.getElementById('convert-all-btn');
    const qualitySlider = document.getElementById('quality');
    const qualityValue = document.getElementById('quality-value');
    const targetFormatSelect = document.getElementById('target-format');
    const qualitySetting = document.getElementById('quality-setting');

    // State
    let files = [];

    // Initialize
    init();

    function init() {
        setupEventListeners();
        updateQualityVisibility();
    }

    function setupEventListeners() {
        // Drag & Drop
        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('drag-over');
        });

        dropZone.addEventListener('dragleave', () => {
            dropZone.classList.remove('drag-over');
        });

        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('drag-over');
            handleFiles(e.dataTransfer.files);
        });

        // File Input
        dropZone.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', (e) => handleFiles(e.target.files));

        // Settings
        qualitySlider.addEventListener('input', (e) => {
            qualityValue.textContent = `${Math.round(e.target.value * 100)}%`;
        });

        targetFormatSelect.addEventListener('change', updateQualityVisibility);

        // Actions
        clearAllBtn.addEventListener('click', clearAllFiles);
        convertAllBtn.addEventListener('click', convertAllFiles);
    }

    function updateQualityVisibility() {
        const format = targetFormatSelect.value;
        if (format === 'image/jpeg' || format === 'image/heic') {
            qualitySetting.style.display = 'flex';
        } else {
            qualitySetting.style.display = 'none';
        }
    }

    function handleFiles(fileList) {
        if (fileList.length > 0) {
            fileListSection.classList.remove('hidden');
        }

        Array.from(fileList).forEach(file => {
            // Prevent duplicates based on name and size
            if (!files.some(f => f.name === file.name && f.size === file.size)) {
                addFile(file);
            }
        });
    }

    function addFile(file) {
        const fileId = Date.now() + Math.random().toString(36).substr(2, 9);
        const fileObj = {
            id: fileId,
            file: file,
            status: 'pending' // pending, processing, success, error
        };
        files.push(fileObj);
        renderFileItem(fileObj);
    }

    function renderFileItem(fileObj) {
        const li = document.createElement('li');
        li.className = 'file-item';
        li.id = `file-${fileObj.id}`;
        
        const ext = fileObj.file.name.split('.').pop().toUpperCase();
        const size = (fileObj.file.size / 1024 / 1024).toFixed(2) + ' MB';

        li.innerHTML = `
            <div class="file-info">
                <div class="file-icon">${ext}</div>
                <div class="file-details">
                    <span class="file-name" title="${fileObj.file.name}">${fileObj.file.name}</span>
                    <span class="file-size">${size}</span>
                </div>
            </div>
            <span class="file-status" id="status-${fileObj.id}">待機中</span>
            <button class="remove-btn" onclick="removeFile('${fileObj.id}')" title="削除">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
        `;
        
        fileList.appendChild(li);
    }

    // Expose removeFile to global scope for onclick handler
    window.removeFile = function(id) {
        files = files.filter(f => f.id !== id);
        const el = document.getElementById(`file-${id}`);
        if (el) el.remove();
        
        if (files.length === 0) {
            fileListSection.classList.add('hidden');
        }
    };

    function clearAllFiles() {
        files = [];
        fileList.innerHTML = '';
        fileListSection.classList.add('hidden');
    }

    async function convertAllFiles() {
        const format = targetFormatSelect.value;
        const quality = parseFloat(qualitySlider.value);
        const preserveExif = document.getElementById('preserve-exif').checked;

        convertAllBtn.disabled = true;
        convertAllBtn.textContent = '変換中...';

        for (const fileObj of files) {
            if (fileObj.status === 'success') continue; // Skip already converted

            updateStatus(fileObj.id, 'processing', '変換中...');
            
            try {
                // Call the converter (defined in heic-converter.js)
                const resultBlob = await HEICConverter.convert(fileObj.file, {
                    format: format,
                    quality: quality,
                    preserveExif: preserveExif
                });

                // Create download link
                const newExt = format.split('/')[1] === 'jpeg' ? 'jpg' : format.split('/')[1];
                const newName = fileObj.file.name.replace(/\.[^/.]+$/, "") + `.${newExt}`;
                
                downloadBlob(resultBlob, newName);
                
                updateStatus(fileObj.id, 'success', '完了');
                fileObj.status = 'success';
            } catch (error) {
                console.error(error);
                updateStatus(fileObj.id, 'error', 'エラー');
                fileObj.status = 'error';
            }
        }

        convertAllBtn.disabled = false;
        convertAllBtn.textContent = 'すべて変換';
    }

    function updateStatus(id, type, text) {
        const el = document.getElementById(`status-${id}`);
        if (el) {
            el.className = `file-status ${type}`;
            el.textContent = text;
        }
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
});
