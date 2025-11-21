/**
 * HEIC Converter Module
 * Handles conversion logic using heic2any and libheif-js
 */

const HEICConverter = {
    /**
     * Convert a file to the target format
     * @param {File} file - The source file
     * @param {Object} options - Conversion options
     * @param {string} options.format - Target MIME type (e.g., 'image/jpeg')
     * @param {number} options.quality - Quality (0.0 to 1.0)
     * @param {boolean} options.preserveExif - Whether to preserve Exif data
     * @returns {Promise<Blob>} - The converted file as a Blob
     */
    async convert(file, options) {
        const sourceType = file.type;
        const targetType = options.format;

        // Case 1: HEIC to Other (Decoding)
        if ((sourceType === 'image/heic' || file.name.toLowerCase().endsWith('.heic')) && targetType !== 'image/heic') {
            return this.decodeHEIC(file, options);
        }

        // Case 2: Other to HEIC (Encoding)
        if (targetType === 'image/heic') {
            return this.encodeHEIC(file, options);
        }

        // Case 3: Other to Other (e.g., PNG to JPEG) - Use Canvas
        return this.convertGeneric(file, options);
    },

    async decodeHEIC(file, options) {
        try {
            // Decode using heic2any
            const blob = await heic2any({
                blob: file,
                toType: options.format,
                quality: options.quality
            });

            const resultBlob = Array.isArray(blob) ? blob[0] : blob;

            if (options.preserveExif && options.format === 'image/jpeg') {
                return await this.transferExif(file, resultBlob);
            }

            return resultBlob;
        } catch (e) {
            console.error("HEIC Decoding failed:", e);
            throw new Error("HEIC decoding failed: " + e.message);
        }
    },

    async encodeHEIC(file, options) {
        // Check if libheif is available
        if (!window.libheif) {
            throw new Error("libheif library not loaded");
        }

        try {
            // 1. Get ImageData from source file
            const imageData = await this.fileToImageData(file);

            // 2. Initialize libheif encoder
            if (!libheif.HeifEncoder) {
                throw new Error("HEIC encoding not supported by this libheif version");
            }

            const encoder = new libheif.HeifEncoder();

            // 3. Encode
            // Note: The API for libheif-js encoding might vary. 
            // We assume a standard structure here.
            const image = encoder.encode({
                width: imageData.width,
                height: imageData.height,
                data: imageData.data, // Uint8ClampedArray
                format: 'rgba'
            }, {
                quality: options.quality
            });

            // 4. Convert result to Blob
            return new Blob([image], { type: 'image/heic' });

        } catch (e) {
            console.error("HEIC Encoding failed:", e);
            throw new Error("HEIC encoding failed: " + e.message);
        }
    },

    async convertGeneric(file, options) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0);

                canvas.toBlob((blob) => {
                    if (options.preserveExif && options.format === 'image/jpeg' && (file.type === 'image/jpeg' || file.name.toLowerCase().endsWith('.jpg'))) {
                        this.transferExif(file, blob).then(resolve).catch(() => resolve(blob));
                    } else {
                        resolve(blob);
                    }
                }, options.format, options.quality);
            };
            img.onerror = reject;
            img.src = URL.createObjectURL(file);
        });
    },

    async transferExif(sourceFile, targetBlob) {
        if (targetBlob.type !== 'image/jpeg') {
            return targetBlob;
        }

        try {
            let exifStr = null;

            // 1. Extract Exif String from Source
            if (sourceFile.type === 'image/jpeg' || sourceFile.name.toLowerCase().endsWith('.jpg') || sourceFile.name.toLowerCase().endsWith('.jpeg')) {
                const sourceData = await this.fileToDataURL(sourceFile);
                const exifObj = piexif.load(sourceData);
                exifStr = piexif.dump(exifObj);
            } else if (sourceFile.type === 'image/heic' || sourceFile.name.toLowerCase().endsWith('.heic')) {
                exifStr = await this.extractExifFromHEIC(sourceFile);
            }

            if (!exifStr) {
                return targetBlob;
            }

            // 2. Insert Exif into Target
            const targetData = await this.blobToDataURL(targetBlob);
            const newJpeg = piexif.insert(exifStr, targetData);

            return this.dataURLToBlob(newJpeg);

        } catch (e) {
            console.warn("Exif transfer failed:", e);
            return targetBlob;
        }
    },

    async extractExifFromHEIC(file) {
        try {
            if (!window.libheif) return null;

            const buffer = await file.arrayBuffer();
            const decoder = new libheif.HeifDecoder();
            const data = decoder.decode(buffer);

            if (!data || data.length === 0) return null;

            const image = data[0];
            const metadata = image.get_metadata();

            // Look for Exif
            if (metadata && metadata.length > 0) {
                for (const meta of metadata) {
                    if (meta.type === 'Exif') {
                        // Convert Uint8Array to binary string
                        let binary = '';
                        const bytes = new Uint8Array(meta.data);
                        const len = bytes.byteLength;
                        for (let i = 0; i < len; i++) {
                            binary += String.fromCharCode(bytes[i]);
                        }

                        // Check for "Exif\0\0" header
                        if (binary.startsWith('Exif\0\0')) {
                            return binary;
                        } else {
                            return 'Exif\0\0' + binary;
                        }
                    }
                }
            }
            return null;

        } catch (e) {
            console.warn("Could not extract Exif from HEIC:", e);
            return null;
        }
    },

    fileToImageData(file) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0);
                resolve(ctx.getImageData(0, 0, img.width, img.height));
            };
            img.onerror = reject;
            img.src = URL.createObjectURL(file);
        });
    },

    fileToDataURL(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    },

    blobToDataURL(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    },

    dataURLToBlob(dataURL) {
        const arr = dataURL.split(',');
        const mime = arr[0].match(/:(.*?);/)[1];
        const bstr = atob(arr[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
            u8arr[n] = bstr.charCodeAt(n);
        }
        return new Blob([u8arr], { type: mime });
    }
};

// Expose to window
window.HEICConverter = HEICConverter;
