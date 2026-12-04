const fs = require('fs');
const path = require('path');
const { cloudinary, isConfigured, cloudName } = require('../config/cloudinary');

const CLOUDINARY_IMAGE_TIMEOUT_MS = 25000;
const CLOUDINARY_VIDEO_TIMEOUT_MS = 60000;
const CLOCK_SYNC_TTL_MS = 10 * 60 * 1000;

function withTimeout(promise, ms, label = 'Cloudinary upload timed out') {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label)), ms);
    })
  ]);
}

/**
 * Enterprise Cloudinary Evidence Management Service
 * Handles server-clock synchronization, folder-organized uploads, asset transformations, and cleanup.
 */
class CloudinaryService {
  constructor() {
    this.clockOffsetMs = 0;
    this.lastClockSyncAt = 0;
    this._clockSyncPromise = null;
    if (isConfigured && cloudName) {
      setTimeout(() => this.syncServerClock().catch(() => {}), 300);
    }
  }

  /**
   * Returns current Unix timestamp (seconds) adjusted for any PC clock skew vs Cloudinary UTC servers.
   */
  getSyncedUnixTimestamp() {
    return Math.floor((Date.now() + this.clockOffsetMs) / 1000);
  }

  /**
   * Synchronizes local-to-Cloudinary UTC clock offset from Cloudinary's HTTP Date header.
   * Prevents "Stale request" errors when local machine time differs from UTC by > 1 hour.
   */
  async syncServerClock(force = false) {
    if (!isConfigured || !cloudName) return this.clockOffsetMs;
    const now = Date.now();
    if (!force && this.lastClockSyncAt > 0 && now - this.lastClockSyncAt < CLOCK_SYNC_TTL_MS) {
      return this.clockOffsetMs;
    }
    if (this._clockSyncPromise && !force) {
      return this._clockSyncPromise;
    }

    this._clockSyncPromise = (async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 9000);
      try {
        const resp = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/ping`, {
          method: 'GET',
          signal: controller.signal
        });
        const serverDateStr = resp.headers.get('date');
        if (serverDateStr) {
          const serverMs = Date.parse(serverDateStr);
          if (!Number.isNaN(serverMs)) {
            this.clockOffsetMs = serverMs - Date.now();
            this.lastClockSyncAt = Date.now();
            if (Math.abs(this.clockOffsetMs) > 60000) {
              console.log(
                `✓ [Cloudinary] Synchronized server clock offset: ${Math.round(this.clockOffsetMs / 1000)}s`
              );
            }
          }
        }
      } catch (err) {
        console.warn('[Cloudinary] Server clock sync skipped:', err.message);
      } finally {
        clearTimeout(timeoutId);
        this._clockSyncPromise = null;
      }
      return this.clockOffsetMs;
    })();

    return this._clockSyncPromise;
  }

  /**
   * Builds the designated Cloudinary folder path for an evidence asset
   * Structure: civicpulse/complaints/{complaintId}/{folderType}/
   */
  getFolderPath(complaintId = 'general', folderType = 'images') {
    const cleanId = String(complaintId).replace(/[^a-zA-Z0-9_-]/g, '_');
    const validFolders = ['images', 'videos', 'thumbnails', 'ai-analysis', 'resolution'];
    const selectedFolder = validFolders.includes(folderType) ? folderType : 'images';
    return `civicpulse/complaints/${cleanId}/${selectedFolder}`;
  }

  async _executeUpload(filePathOrBuffer, uploadOptions, timeoutMs) {
    if (Buffer.isBuffer(filePathOrBuffer)) {
      return withTimeout(
        new Promise((resolve, reject) => {
          const stream = cloudinary.uploader.upload_stream(uploadOptions, (err, result) => {
            if (err) return reject(err);
            resolve(result);
          });
          stream.end(filePathOrBuffer);
        }),
        timeoutMs + 1000
      );
    }

    return withTimeout(
      cloudinary.uploader.upload(filePathOrBuffer, uploadOptions),
      timeoutMs + 1000
    );
  }

  /**
   * Uploads an evidence file to Cloudinary with folder hierarchy & tags
   * Supports local file path or file buffer
   */
  async uploadEvidence(filePathOrBuffer, options = {}) {
    const {
      complaintId = 'temp',
      folderType = 'images',
      resourceType = 'auto', // 'image' | 'video' | 'auto'
      originalFilename = 'evidence',
      tags = []
    } = options;

    const folder = this.getFolderPath(complaintId, folderType);
    const publicIdPrefix = path.parse(originalFilename).name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const timeoutMs = resourceType === 'video' ? CLOUDINARY_VIDEO_TIMEOUT_MS : CLOUDINARY_IMAGE_TIMEOUT_MS;

    // 1. Always upload to Cloudinary when configured (synchronizing UTC timestamp first)
    if (isConfigured) {
      await this.syncServerClock(false);

      const buildOptions = () => {
        const ts = this.getSyncedUnixTimestamp();
        return {
          folder,
          resource_type: resourceType,
          timeout: timeoutMs,
          timestamp: ts,
          public_id: `${publicIdPrefix}_${ts}_${Math.floor(Math.random() * 1000)}`,
          tags: ['civicpulse', 'evidence', String(complaintId), ...tags],
          overwrite: false
        };
      };

      try {
        let uploadResult;
        try {
          uploadResult = await this._executeUpload(filePathOrBuffer, buildOptions(), timeoutMs);
        } catch (firstErr) {
          const firstMsg = String(firstErr?.message || '');
          if (/stale request|timestamp/i.test(firstMsg)) {
            console.warn('[Cloudinary] Timestamp skew detected, re-syncing server clock and retrying...');
            await this.syncServerClock(true);
            uploadResult = await this._executeUpload(filePathOrBuffer, buildOptions(), timeoutMs);
          } else {
            throw firstErr;
          }
        }

        const isVideo = uploadResult.resource_type === 'video';

        // Cleanup local temporary file once safely stored in Cloudinary
        if (typeof filePathOrBuffer === 'string' && fs.existsSync(filePathOrBuffer)) {
          try {
            fs.unlinkSync(filePathOrBuffer);
            console.log(`✓ [Cloudinary] Cleaned up temporary local upload: ${path.basename(filePathOrBuffer)}`);
          } catch (unlinkErr) {
            console.warn(`⚠️ [Cloudinary] Failed to unlink temporary local upload: ${unlinkErr.message}`);
          }
        }

        return {
          success: true,
          is_cloud: true,
          cloudinary_public_id: uploadResult.public_id,
          cloudinary_url: uploadResult.url,
          secure_url: uploadResult.secure_url,
          resource_type: uploadResult.resource_type || (isVideo ? 'video' : 'image'),
          format: uploadResult.format,
          width: uploadResult.width || null,
          height: uploadResult.height || null,
          file_size: uploadResult.bytes || 0,
          duration: uploadResult.duration || null,
          original_filename: originalFilename,
          thumbnail_url: this.getThumbnailUrl(uploadResult.public_id, { resourceType: uploadResult.resource_type }),
          optimized_url: this.getOptimizedUrl(uploadResult.public_id, { resourceType: uploadResult.resource_type })
        };
      } catch (cloudErr) {
        if (typeof filePathOrBuffer === 'string' && fs.existsSync(filePathOrBuffer)) {
          try { fs.unlinkSync(filePathOrBuffer); } catch (_) {}
        }
        const msg = String(cloudErr?.message || cloudErr);
        console.error('❌ [Cloudinary] Upload failed:', msg);
        throw new Error(`Cloudinary upload failed: ${msg}`);
      }
    }

    // 2. Fallback to local uploads only when Cloudinary is not configured in .env
    const uploadsDir = path.resolve(__dirname, '../../uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const safeOriginal = path.basename(originalFilename || 'evidence').replace(/[^a-zA-Z0-9._-]/g, '_');
    let destFilename = '';
    let finalPath = '';
    let fileSize = 0;

    if (Buffer.isBuffer(filePathOrBuffer)) {
      destFilename = `evidence-${Date.now()}-${Math.floor(Math.random() * 10000)}-${safeOriginal}`;
      finalPath = path.join(uploadsDir, destFilename);
      fs.writeFileSync(finalPath, filePathOrBuffer);
      fileSize = filePathOrBuffer.length;
    } else if (typeof filePathOrBuffer === 'string') {
      const extFromPath = path.extname(safeOriginal) || path.extname(filePathOrBuffer) || '.jpg';
      const baseStem = path.parse(safeOriginal).name || 'evidence';
      destFilename = `evidence-${Date.now()}-${Math.floor(Math.random() * 10000)}-${baseStem}${extFromPath}`;
      finalPath = path.join(uploadsDir, destFilename);
      fs.copyFileSync(filePathOrBuffer, finalPath);
      if (fs.existsSync(finalPath)) {
        fileSize = fs.statSync(finalPath).size;
      }
    }

    const ext = path.extname(destFilename).replace('.', '').toLowerCase();
    const isVideo = ['mp4', 'webm', 'mov', 'quicktime'].includes(ext);
    const localUrl = `/uploads/${destFilename}`;

    return {
      success: true,
      is_cloud: false,
      cloudinary_public_id: `local_civicpulse_${destFilename}`,
      cloudinary_url: localUrl,
      secure_url: localUrl,
      resource_type: isVideo ? 'video' : 'image',
      format: ext || 'jpg',
      width: 1280,
      height: 720,
      file_size: fileSize,
      duration: isVideo ? 10.0 : null,
      original_filename: originalFilename,
      thumbnail_url: localUrl,
      optimized_url: localUrl
    };
  }

  /**
   * Deletes an asset from Cloudinary cleanly to prevent orphaned storage
   */
  async deleteEvidence(publicId, resourceType = 'image') {
    if (!publicId) return { success: false, message: 'No public ID provided' };

    if (publicId.startsWith('local_civicpulse_')) {
      // Local fallback removal
      const filename = publicId.replace('local_civicpulse_', '');
      const localPath = path.resolve(__dirname, '../../uploads', filename);
      if (fs.existsSync(localPath)) {
        try { fs.unlinkSync(localPath); } catch (e) {}
      }
      return { success: true, result: 'ok', local: true };
    }

    if (!isConfigured) {
      return { success: true, result: 'skipped_not_configured' };
    }

    try {
      await this.syncServerClock(false);
      const ts = this.getSyncedUnixTimestamp();
      if (Math.abs(this.clockOffsetMs) > 300000) {
        const res = await cloudinary.api.delete_resources([publicId], {
          resource_type: resourceType,
          invalidate: true
        });
        const status = res?.deleted?.[publicId];
        return { success: status === 'deleted' || status === 'not_found', result: status || 'deleted' };
      }
      const res = await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType,
        invalidate: true,
        timestamp: ts
      });
      return { success: res.result === 'ok' || res.result === 'not found', result: res.result };
    } catch (err) {
      if (/stale request|timestamp/i.test(String(err?.message || ''))) {
        try {
          await this.syncServerClock(true);
          const apiRes = await cloudinary.api.delete_resources([publicId], {
            resource_type: resourceType,
            invalidate: true
          });
          const status = apiRes?.deleted?.[publicId];
          return { success: status === 'deleted' || status === 'not_found', result: status || 'deleted' };
        } catch (retryErr) {
          console.error('Cloudinary destroy fallback error:', retryErr.message);
          return { success: false, error: retryErr.message };
        }
      }
      console.error('Cloudinary destroy error:', err.message);
      return { success: false, error: err.message };
    }
  }

  resolveLocalOrRaw(publicId) {
    if (!publicId) return publicId;
    if (publicId.startsWith('local_civicpulse_')) {
      return `/uploads/${publicId.replace('local_civicpulse_', '')}`;
    }
    return publicId;
  }

  /**
   * Generates optimized delivery URL with automatic format and quality (f_auto, q_auto)
   */
  getOptimizedUrl(publicId, options = {}) {
    if (!publicId || publicId.startsWith('local_') || publicId.startsWith('http')) {
      return this.resolveLocalOrRaw(publicId);
    }
    if (!isConfigured) return publicId;

    const { width, height, crop = 'limit', resourceType = 'image' } = options;
    const transformation = [
      { fetch_format: 'auto', quality: 'auto' }
    ];

    if (width || height) {
      transformation.push({ width, height, crop });
    }

    return cloudinary.url(publicId, {
      resource_type: resourceType,
      secure: true,
      transformation
    });
  }

  /**
   * Generates thumbnail transformation URL for complaint lists and cards
   * (e.g., 300x200 smart gravity crop)
   */
  getThumbnailUrl(publicId, options = {}) {
    if (!publicId || publicId.startsWith('local_') || publicId.startsWith('http')) {
      return this.resolveLocalOrRaw(publicId);
    }
    if (!isConfigured) return publicId;

    const { width = 320, height = 220, resourceType = 'image' } = options;

    return cloudinary.url(publicId, {
      resource_type: resourceType,
      secure: true,
      transformation: [
        { width, height, crop: 'fill', gravity: 'auto', fetch_format: 'auto', quality: 'auto' }
      ]
    });
  }

  /**
   * Generates a heavily blurred URL for sensitive or restricted incident previews
   */
  getBlurredUrl(publicId, options = {}) {
    if (!publicId || publicId.startsWith('local_') || publicId.startsWith('http')) {
      return this.resolveLocalOrRaw(publicId);
    }
    if (!isConfigured) return publicId;

    return cloudinary.url(publicId, {
      resource_type: options.resourceType || 'image',
      secure: true,
      transformation: [
        { effect: 'blur:1200' },
        { fetch_format: 'auto', quality: 'auto' }
      ]
    });
  }

  /**
   * Generates time-limited signed URL for authorized access
   */
  generateSignedUrl(publicId, options = {}) {
    if (!publicId || publicId.startsWith('local_') || publicId.startsWith('http')) {
      return this.resolveLocalOrRaw(publicId);
    }
    if (!isConfigured) return publicId;

    const { expiresInSeconds = 3600, resourceType = 'image' } = options;
    const expiresAt = this.getSyncedUnixTimestamp() + expiresInSeconds;

    return cloudinary.url(publicId, {
      resource_type: resourceType,
      secure: true,
      sign_url: true,
      expires_at: expiresAt
    });
  }
}

module.exports = new CloudinaryService();
