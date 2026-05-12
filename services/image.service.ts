import sharp from 'sharp';
import * as path from 'path';
import * as fs from 'fs/promises';
import { Template, TemplateFrame } from './types';

export interface PhotoFilter {
    brightness: number;
    contrast: number;
    grayscale: boolean;
}

export class ImageService {
    private async getMaskOverlay(frame: TemplateFrame): Promise<Buffer | null> {
        let maskSvg = '';
        if (frame.shape === 'circle') {
            maskSvg = `<svg width="${frame.width}" height="${frame.height}">
                <rect x="0" y="0" width="${frame.width}" height="${frame.height}" rx="${frame.width / 2}" ry="${frame.height / 2}" fill="white" />
            </svg>`;
        } else if (frame.shape === 'heart') {
            maskSvg = `<svg width="${frame.width}" height="${frame.height}" viewBox="152.7 238.7 488 379.2" preserveAspectRatio="none">
                <path d="M 272.70141,238.71731 C 206.46141,238.71731 152.70141,292.47731 152.70141,358.71731 C 152.70141,493.46212 288.63461,521.28716 396.70141,617.91731 C 504.76821,521.28716 640.70141,493.46212 640.70141,358.71731 C 640.70141,292.47731 586.94141,238.71731 520.70141,238.71731 C 492.39938,238.71731 466.31524,248.61263 445.70141,265.18606 L 396.70141,304.59231 L 347.70141,265.18606 C 327.08758,248.61263 301.00344,238.71731 272.70141,238.71731 z" fill="white" />
            </svg>`;
        } else if (frame.shape === 'star') {
            maskSvg = `<svg width="${frame.width}" height="${frame.height}" viewBox="202.9 165.7 198.8 190.6" preserveAspectRatio="none">
                <path d="M 302.34863,165.7196 L 329.58983,235.15064 L 401.76993,238.82582 L 345.52989,286.06822 L 364.5779,356.36872 L 302.34863,316.58628 L 240.11936,356.36872 L 259.16736,286.06822 L 202.92733,238.82582 L 275.10743,235.15064 L 302.34863,165.7196 z" fill="white" />
            </svg>`;
        } else if (frame.shape === 'triangle') {
            maskSvg = `<svg width="${frame.width}" height="${frame.height}" viewBox="260 224.5 207 187" preserveAspectRatio="none">
                <path d="M 363.5,224.5 L 467,411.5 L 260,411.5 z" fill="white" />
            </svg>`;
        } else if (frame.shape === 'hexagon') {
            maskSvg = `<svg width="${frame.width}" height="${frame.height}" viewBox="287 236.5 133 154" preserveAspectRatio="none">
                <path d="M 353.5,236.5 L 420,275 L 420,352 L 353.5,390.5 L 287,352 L 287,275 z" fill="white" />
            </svg>`;
        } else if (frame.shape === 'custom' && frame.path_data) {
            try {
                if (frame.path_data.trim().startsWith('[')) {
                    const points = JSON.parse(frame.path_data);
                    if (Array.isArray(points) && points.length > 0) {
                        const minX = Math.min(...points.map((p: any) => p.x));
                        const minY = Math.min(...points.map((p: any) => p.y));
                        const maxX = Math.max(...points.map((p: any) => p.x));
                        const maxY = Math.max(...points.map((p: any) => p.y));
                        const pWidth = maxX - minX || 1;
                        const pHeight = maxY - minY || 1;

                        const pointsStr = points.map((p: any) =>
                            `${((p.x - minX) / pWidth) * 100},${((p.y - minY) / pHeight) * 100}`
                        ).join(' ');

                        maskSvg = `<svg width="${frame.width}" height="${frame.height}" viewBox="0 0 100 100" preserveAspectRatio="none">
                            <polygon points="${pointsStr}" fill="white" />
                        </svg>`;
                    }
                } else {
                    maskSvg = `<svg width="${frame.width}" height="${frame.height}" preserveAspectRatio="none">
                        <path d="${frame.path_data}" fill="white" />
                    </svg>`;
                }
            } catch (e) {
                console.error("Failed to parse custom path_data in ImageService", e);
                maskSvg = `<svg width="${frame.width}" height="${frame.height}" preserveAspectRatio="none">
                    <path d="${frame.path_data}" fill="white" />
                </svg>`;
            }
        }

        if (maskSvg) {
            return Buffer.from(maskSvg);
        }

        if (frame.mask) {
            try {
                const res = await fetch(frame.mask);
                const ab = await res.arrayBuffer();
                return Buffer.from(ab);
            } catch (e) {
                console.error(`[ImageService] Failed to fetch mask: ${frame.mask}`, e);
            }
        }

        return null;
    }

    async processPhoto(photos: string[], options: { template?: Template, type?: string, mask?: string, photoFilters?: Record<number, PhotoFilter> }): Promise<string> {
        console.log(`[ImageService] Processing ${photos.length} photos with Template: ${options.template?.name || options.type}`);
        try {
            const { template, photoFilters } = options;

            // Create a blank placeholder for missing photos
            const blankBuffer = await sharp({
                create: {
                    width: 800,
                    height: 600,
                    channels: 4,
                    background: { r: 240, g: 240, b: 240, alpha: 1 }
                }
            }).png().toBuffer();

            const buffers = await Promise.all(photos.map(async (data, i) => {
                if (!data || data.length < 10) {
                    console.log(`[ImageService] Photo ${i} is empty, using placeholder`);
                    return blankBuffer;
                }
                const base64 = data.split(';base64,').pop();
                return Buffer.from(base64 || '', 'base64');
            }));

            let resultBuffer: Buffer;

            // DYNAMIC COORDINATE PROCESSING
            if (template && template.frames && template.frames.length > 0) {
                console.log(`[ImageService] Using Dynamic Template: ${template.name}`);

                // 1. Fetch the background template image
                console.log(`[ImageService] Fetching template background: ${template.template_image}`);
                const bgRes = await fetch(template.template_image);
                const bgArrayBuffer = await bgRes.arrayBuffer();
                const bgBuffer = Buffer.from(bgArrayBuffer);

                // 2. Prepare composite layers
                const compositeLayers: sharp.OverlayOptions[] = [];

                for (let i = 0; i < template.frames.length; i++) {
                    const frame = template.frames[i];
                    const photoBuffer = buffers[i] || blankBuffer;

                    console.log(`[ImageService] Compositing frame ${i + 1}: ${frame.width}x${frame.height} at ${frame.x},${frame.y}`);

                    // Resize photo to fit frame exactly (using fit: 'cover' to fill space)
                    let photoSharp = sharp(photoBuffer)
                        .resize(frame.width, frame.height, {
                            fit: 'cover',
                            position: 'center'
                        });

                    // Apply rotation if angle is present
                    if (frame.angle) {
                        photoSharp = photoSharp.rotate(frame.angle);
                    }

                    // Apply per-photo filters if available
                    if (photoFilters && photoFilters[i]) {
                        const filter = photoFilters[i];
                        console.log(`[ImageService] Applying filters to photo ${i}: brightness=${filter.brightness}%, contrast=${filter.contrast}%, grayscale=${filter.grayscale}`);

                        // Apply grayscale
                        if (filter.grayscale) {
                            photoSharp = photoSharp.grayscale();
                        }

                        // Apply brightness (as multiplier: 100 = 1.0, 200 = 2.0)
                        const b = filter.brightness / 100;
                        if (b !== 1) {
                            photoSharp = photoSharp.modulate({ brightness: b });
                        }

                        // Apply contrast using linear transformation
                        const c = filter.contrast / 100;
                        if (c !== 1) {
                            photoSharp = photoSharp.linear(c, -(128 * c) + 128);
                        }
                    }

                    // Handle Shapes and Masks
                    const maskOverlay = await this.getMaskOverlay(frame);
                    if (maskOverlay) {
                        photoSharp = photoSharp.composite([{ input: maskOverlay, blend: 'dest-in' }]);
                    }

                    const processedPhoto = await photoSharp.png().toBuffer();
                    const meta = await sharp(processedPhoto).metadata();
                    const rotatedW = meta.width || frame.width;
                    const rotatedH = meta.height || frame.height;

                    compositeLayers.push({
                        input: processedPhoto,
                        top: Math.round((frame.y + frame.height / 2) - rotatedH / 2),
                        left: Math.round((frame.x + frame.width / 2) - rotatedW / 2)
                    });
                }

                // 3. Composite all photos onto a white base, then overlay the template
                // Create blank base
                const metadata = await sharp(bgBuffer).metadata();
                const w = metadata.width || 1200;
                const h = metadata.height || 1800;

                const base = sharp({
                    create: {
                        width: w,
                        height: h,
                        channels: 4,
                        background: { r: 255, g: 255, b: 255, alpha: 1 }
                    }
                });

                // Add Template as the last layer (Top)
                compositeLayers.push({
                    input: bgBuffer,
                    top: 0,
                    left: 0
                });

                resultBuffer = await base
                    .composite(compositeLayers)
                    .png({ compressionLevel: 0 }) // High quality PNG
                    .toBuffer();

            } else {
                // FALLBACK TO HARDCODED LAYOUTS
                console.log(`[ImageService] Falling back to legacy layout logic`);
                // A3 Size at 300 DPI: 3508 x 4961 pixels
                const CANVAS_WIDTH = 3508;
                const CANVAS_HEIGHT = 4961;

                if (options.type === 'GRID4') {
                    const bg = sharp({
                        create: { width: CANVAS_WIDTH, height: CANVAS_HEIGHT, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } }
                    });
                    const cellWidth = 580;
                    const cellHeight = 880;
                    const resized = await Promise.all(buffers.slice(0, 4).map(b => sharp(b).resize(cellWidth, cellHeight, { fit: 'cover' }).toBuffer()));
                    resultBuffer = await bg.composite([
                        { input: resized[0], top: 20, left: 20 },
                        { input: resized[1], top: 20, left: 600 },
                        { input: resized[2], top: 900, left: 20 },
                        { input: resized[3], top: 900, left: 600 }
                    ]).png().toBuffer();
                } else {
                    resultBuffer = await sharp(buffers[0])
                        .resize(CANVAS_WIDTH, CANVAS_HEIGHT, { fit: 'cover' })
                        .png()
                        .toBuffer();
                }
            }

            console.log(`[ImageService] Successfully processed image, result buffer size: ${resultBuffer.length}`);
            return `data:image/png;base64,${resultBuffer.toString('base64')}`;
        } catch (error) {
            console.error('[ImageService] Image processing failed:', error);
            return photos[0] || '';
        }
    }

    async processEditedPhotos(editedPhotos: string[], options: { template?: Template }): Promise<string> {
        console.log(`[ImageService] Processing ${editedPhotos.length} edited photos with Template: ${options.template?.name}`);
        try {
            const { template } = options;

            if (!template || !template.frames || template.frames.length === 0) {
                console.warn('[ImageService] No template provided for edited photos');
                return editedPhotos[0] || '';
            }

            console.log(`[ImageService] Using Template: ${template.name}`);

            // 1. Fetch the background template image
            console.log(`[ImageService] Fetching template background: ${template.template_image}`);
            const bgRes = await fetch(template.template_image);
            const bgArrayBuffer = await bgRes.arrayBuffer();
            const bgBuffer = Buffer.from(bgArrayBuffer);

            // 2. Get template dimensions
            const metadata = await sharp(bgBuffer).metadata();
            const w = metadata.width || 1200;
            const h = metadata.height || 1800;

            // 3. Prepare composite layers for edited photos
            const compositeLayers: sharp.OverlayOptions[] = [];

            for (let i = 0; i < template.frames.length; i++) {
                const frame = template.frames[i];
                const editedPhotoBase64 = editedPhotos[i];

                if (!editedPhotoBase64) {
                    console.log(`[ImageService] No edited photo for frame ${i}, skipping`);
                    continue;
                }

                const base64 = editedPhotoBase64.split(';base64,').pop();
                const photoBuffer = Buffer.from(base64 || '', 'base64');

                console.log(`[ImageService] Compositing edited photo ${i + 1}: ${frame.width}x${frame.height} at ${frame.x},${frame.y}`);

                // Resize edited photo to fit frame exactly
                let photoSharp = sharp(photoBuffer)
                    .resize(frame.width, frame.height, {
                        fit: 'cover',
                        position: 'center'
                    });

                // Handle Shapes and Masks
                const maskOverlay = await this.getMaskOverlay(frame);
                if (maskOverlay) {
                    photoSharp = photoSharp.composite([{ input: maskOverlay, blend: 'dest-in' }]);
                }

                const resizedPhoto = await photoSharp.png().toBuffer();

                compositeLayers.push({
                    input: resizedPhoto,
                    top: frame.y,
                    left: frame.x
                });
            }

            // 4. Create white base
            const base = sharp({
                create: {
                    width: w,
                    height: h,
                    channels: 4,
                    background: { r: 255, g: 255, b: 255, alpha: 1 }
                }
            });

            // 5. Add Template as the last layer (On Top)
            compositeLayers.push({
                input: bgBuffer,
                top: 0,
                left: 0
            });

            // 6. Composite everything
            const resultBuffer = await base
                .composite(compositeLayers)
                .png({ compressionLevel: 0 })
                .toBuffer();

            console.log(`[ImageService] Successfully processed edited photos, result buffer size: ${resultBuffer.length}`);
            return `data:image/png;base64,${resultBuffer.toString('base64')}`;
        } catch (error) {
            console.error('[ImageService] Edited photos processing failed:', error);
            return editedPhotos[0] || '';
        }
    }

    async maskCircle(base64: string): Promise<string> {
        try {
            const buffer = Buffer.from(base64.replace(/^data:image\/\w+;base64,/, ""), 'base64');
            const metadata = await sharp(buffer).metadata();
            const width = metadata.width || 800;
            const height = metadata.height || 600;

            // To make a perfect circle, we need to crop to a square first
            const size = Math.min(width, height);

            const circleMask = Buffer.from(
                `<svg width="${size}" height="${size}">
                    <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="white" />
                </svg>`
            );

            const result = await sharp(buffer)
                .resize(size, size, { fit: 'cover', position: 'center' })
                .composite([{ input: circleMask, blend: 'dest-in' }])
                .png()
                .toBuffer();

            return `data:image/png;base64,${result.toString('base64')}`;
        } catch (err) {
            console.error('[ImageService] maskCircle failed:', err);
            return base64;
        }
    }
    async createSlideshowVideo(photos: string[]): Promise<string> {
        console.log(`[ImageService] Generating Slideshow MP4 from ${photos.length} frames.`);
        try {
            if (!photos || photos.length === 0) return '';

            const ffmpeg = require('fluent-ffmpeg');
            let ffmpegPath = require('ffmpeg-static');

            if (typeof ffmpegPath === 'string' && ffmpegPath.includes('app.asar')) {
                ffmpegPath = ffmpegPath.replace('app.asar', 'app.asar.unpacked');
            }

            if (ffmpegPath) {
                ffmpeg.setFfmpegPath(ffmpegPath);
            }

            const os = require('os');
            const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'photobooth-slideshow-'));
            const outputId = require('uuid').v4();
            const outputPath = path.join(tempDir, `${outputId}.mp4`);

            // Standardize dimensions based on the first photo to avoid ffmpeg dimension errors
            const firstBase64 = photos[0].split(';base64,').pop();
            if (!firstBase64) return '';
            const firstMeta = await sharp(Buffer.from(firstBase64, 'base64')).metadata();
            let targetW = firstMeta.width || 1200;
            let targetH = firstMeta.height || 1800;
            if (targetW % 2 !== 0) targetW++;
            if (targetH % 2 !== 0) targetH++;

            // Resize to target to ensure all frames are same size just once per photo
            const jpegs: string[] = [];
            for (let i = 0; i < photos.length; i++) {
                const base64 = photos[i].split(';base64,').pop();
                if (base64) {
                    const buffer = Buffer.from(base64, 'base64');
                    const processed = await sharp(buffer)
                        .resize(targetW, targetH, { fit: 'cover' })
                        .jpeg({ quality: 90 })
                        .toBuffer();
                    
                    const framePath = path.join(tempDir, `photo-${i}.jpg`);
                    await fs.writeFile(framePath, processed);
                    jpegs.push(`photo-${i}.jpg`);
                }
            }

            // Loop 4 times to make it a decent length (e.g. 4 loops * 4 photos * 0.5s = 8s)
            const loops = 4;
            const duration = 0.5;

            // Create concat text file
            let concatContent = '';
            for (let l = 0; l < loops; l++) {
                for (let i = 0; i < jpegs.length; i++) {
                    concatContent += `file '${jpegs[i]}'\n`;
                    concatContent += `duration ${duration}\n`;
                }
            }
            // FFMPEG concat demuxer requires the last file to be repeated without duration
            if (jpegs.length > 0) {
                concatContent += `file '${jpegs[jpegs.length - 1]}'\n`;
            }

            const concatTxtPath = path.join(tempDir, 'concat.txt');
            await fs.writeFile(concatTxtPath, concatContent);

            return new Promise((resolve, reject) => {
                ffmpeg()
                    .input(concatTxtPath)
                    .inputOptions(['-f concat', '-safe 0'])
                    .outputOptions([
                        '-c:v libx264',
                        '-crf 28',
                        '-preset veryfast',
                        '-threads 2',
                        '-vf scale=720:-2',
                        '-pix_fmt yuv420p',
                        '-movflags +faststart',
                        '-y'
                    ])
                    .output(outputPath)
                    .on('end', async () => {
                        try {
                            const videoBuffer = await fs.readFile(outputPath);
                            const base64Video = `data:video/mp4;base64,${videoBuffer.toString('base64')}`;
                            await fs.rm(tempDir, { recursive: true, force: true });
                            resolve(base64Video);
                        } catch (e) {
                            reject(e);
                        }
                    })
                    .on('error', (err: any) => {
                        console.error('[ImageService] ffmpeg slideshow error:', err);
                        reject(err);
                    })
                    .run();
            });

        } catch (error) {
            console.error('[ImageService] Slideshow generation failed:', error);
            return '';
        }
    }

    async createLivePhotoVideo(photos: string[], options: { template?: Template, targetFrameIndex?: number }): Promise<string> {
        console.log(`[ImageService] Generating MP4 from ${photos.length} frames.`);
        try {
            if (!photos || photos.length === 0) return '';

            // Setup ffmpeg
            const ffmpeg = require('fluent-ffmpeg');
            let ffmpegPath = require('ffmpeg-static');

            // Fix for ASAR: ffmpeg-static might point inside app.asar which is not executable
            if (typeof ffmpegPath === 'string' && ffmpegPath.includes('app.asar')) {
                ffmpegPath = ffmpegPath.replace('app.asar', 'app.asar.unpacked');
            }

            if (ffmpegPath) {
                console.log(`[ImageService] Using ffmpeg at: ${ffmpegPath}`);
                ffmpeg.setFfmpegPath(ffmpegPath);
            }

            const os = require('os');
            const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'photobooth-mp4-'));
            const outputId = require('uuid').v4();
            const outputPath = path.join(tempDir, `${outputId}.mp4`);

            console.log(`[ImageService] Temp dir for frame MP4: ${tempDir}`);

            // Determine dimensions
            let width = 4000;
            let height = 3000;
            if (options.template && options.template.frames && options.targetFrameIndex !== undefined) {
                const frame = options.template.frames[options.targetFrameIndex];
                if (frame) {
                    // Ensure even dimensions for H.264
                    width = frame.width % 2 === 0 ? frame.width : frame.width + 1;
                    height = frame.height % 2 === 0 ? frame.height : frame.height + 1;
                }
            }

            // Write frames to disk ONCE
            const framePaths: string[] = [];
            for (let i = 0; i < photos.length; i++) {
                const base64 = photos[i].split(';base64,').pop();

                if (base64) {
                    const framePath = path.join(tempDir, `frame-${i.toString().padStart(3, '0')}.jpg`);
                    let photoSharp = sharp(Buffer.from(base64, 'base64'))
                        .resize(width, height, { fit: 'cover' });

                    // Apply rotation if angle is present
                    if (options.template && options.template.frames && options.targetFrameIndex !== undefined) {
                        const frame = options.template.frames[options.targetFrameIndex];
                        if (frame && frame.angle) {
                            photoSharp = photoSharp.rotate(frame.angle);
                        }
                    }

                    // Handle Shapes and Masks
                    if (options.template && options.template.frames && options.targetFrameIndex !== undefined) {
                        const frame = options.template.frames[options.targetFrameIndex];
                        if (frame) {
                            const maskOverlay = await this.getMaskOverlay(frame);
                            if (maskOverlay) {
                                photoSharp = photoSharp.composite([{ input: maskOverlay, blend: 'dest-in' }]);
                            }
                        }
                    }

                    await photoSharp
                        .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
                        .toFile(framePath);
                    framePaths.push(`frame-${i.toString().padStart(3, '0')}.jpg`);
                }
            }

            console.log(`[ImageService] Frames written to ${tempDir}. Generating concat.txt...`);

            // Target: 9s @ 30fps = 270 frames
            const TARGET_FPS = 30;
            const TARGET_DURATION_SEC = 9;
            const TOTAL_FRAMES = TARGET_FPS * TARGET_DURATION_SEC;
            const frameDuration = (1 / TARGET_FPS).toFixed(5);

            let concatContent = '';
            for (let i = 0; i < TOTAL_FRAMES; i++) {
                concatContent += `file '${framePaths[i % framePaths.length]}'\n`;
                concatContent += `duration ${frameDuration}\n`;
            }
            if (framePaths.length > 0) {
                concatContent += `file '${framePaths[(TOTAL_FRAMES - 1) % framePaths.length]}'\n`;
            }

            const concatTxtPath = path.join(tempDir, 'concat.txt');
            await fs.writeFile(concatTxtPath, concatContent);

            console.log(`[ImageService] concat.txt generated. Starting ffmpeg...`);

            return new Promise((resolve, reject) => {
                ffmpeg()
                    .input(concatTxtPath)
                    .inputOptions(['-f concat', '-safe 0'])
                    .outputOptions([
                        '-c:v libx264',
                        '-crf 28',
                        '-preset veryfast', // Use veryfast for good compression/speed ratio
                        '-threads 2', // Limit threads per ffmpeg instance
                        '-vsync vfr',
                        '-vf scale=720:-2', // Resize to web-friendly width
                        '-pix_fmt yuv420p', // Required for broad player compatibility
                        '-movflags +faststart',
                        '-y' // Overwrite
                    ])
                    .output(outputPath)
                    .on('end', async () => {
                        console.log('[ImageService] MP4 processing finished');
                        try {
                            const videoBuffer = await fs.readFile(outputPath);
                            const base64Video = `data:video/mp4;base64,${videoBuffer.toString('base64')}`;

                            // Cleanup
                            await fs.rm(tempDir, { recursive: true, force: true });

                            resolve(base64Video);
                        } catch (e) {
                            reject(e);
                        }
                    })
                    .on('error', (err: any) => {
                        console.error('[ImageService] ffmpeg error:', err);
                        reject(err);
                    })
                    .run();
            });

        } catch (error) {
            console.error('[ImageService] MP4 generation failed:', error);
            // Fallback? returning empty for now
            return '';
        }
    }

    async createCompositeVideo(burstsMap: Record<number, string[]>, template: Template, stickers: any[] = [], options?: { brightness?: number, contrast?: number, grayscale?: boolean }, onProgress?: (progress: number) => void): Promise<string> {
        console.log(`[ImageService] Generating Composite MP4 from bursts... Stickers: ${stickers.length}`);

        try {
            // Setup ffmpeg
            const ffmpeg = require('fluent-ffmpeg');
            let ffmpegPath = require('ffmpeg-static');

            // Fix for ASAR: ffmpeg-static might point inside app.asar which is not executable
            if (typeof ffmpegPath === 'string' && ffmpegPath.includes('app.asar')) {
                ffmpegPath = ffmpegPath.replace('app.asar', 'app.asar.unpacked');
            }

            if (ffmpegPath) {
                console.log(`[ImageService] Using ffmpeg at: ${ffmpegPath}`);
                ffmpeg.setFfmpegPath(ffmpegPath);
            } else {
                console.error('[ImageService] ffmpeg-static failed to provide a path!');
            }

            const os = require('os');
            const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'photobooth-composite-'));
            const outputId = require('uuid').v4();
            const outputPath = path.join(tempDir, `${outputId}.mp4`);

            console.log(`[ImageService] Temp working dir: ${tempDir}`);

            if (onProgress) onProgress(5);

            // 1. Fetch Template Background & Metadata
            const res = await fetch(template.template_image);
            const ab = await res.arrayBuffer();
            const bgBuffer = Buffer.from(ab);
            const metadata = await sharp(bgBuffer).metadata();

            // Target logical width (at least 2000px for HD, or original width if higher)
            const TARGET_WIDTH = Math.max(metadata.width || 0, 2000);
            const scale = TARGET_WIDTH / (metadata.width || TARGET_WIDTH);
            let width = TARGET_WIDTH;
            let height = Math.round((metadata.height || 0) * scale);

            // Ensure even
            if (width % 2 !== 0) width++;
            if (height % 2 !== 0) height++;

            console.log(`[ImageService] Composite resolution: ${width}x${height}`);

            // Resize background once
            const resizedBg = await sharp(bgBuffer).resize(width, height).toBuffer();

            if (onProgress) onProgress(10);

            // 1.5 Prepare Stickers (Fetch & Resize once)
            const preparedStickers: sharp.OverlayOptions[] = [];
            if (stickers && stickers.length > 0) {
                for (let sIdx = 0; sIdx < stickers.length; sIdx++) {
                    const sticker = stickers[sIdx];
                    try {
                        const sRes = await fetch(sticker.url);
                        const sBuffer = Buffer.from(await sRes.arrayBuffer());
                        // target sticker width ~20% of video width
                        const baseWidth = width * 0.2;
                        const finalW = Math.round(baseWidth * sticker.scale);

                        const rotated = await sharp(sBuffer)
                            .resize({ width: finalW })
                            .rotate(sticker.rotation, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
                            .toBuffer();

                        const rMeta = await sharp(rotated).metadata();
                        const x = Math.round((sticker.x / 100) * width);
                        const y = Math.round((sticker.y / 100) * height);

                        preparedStickers.push({
                            input: rotated,
                            left: x - Math.floor((rMeta.width || 0) / 2),
                            top: y - Math.floor((rMeta.height || 0) / 2)
                        });
                    } catch (e) {
                        console.error("Sticker prep failed", e);
                    }
                    if (onProgress) onProgress(10 + Math.round((sIdx + 1) / stickers.length * 10)); // 10% to 20%
                }
            }

            if (onProgress) onProgress(20);

            // 2. Determine Frame Count (Loop to 9s)
            const validBursts: Record<number, Buffer[]> = {};
            let maxBurstLength = 0;

            for (const [key, frames] of Object.entries(burstsMap)) {
                if (frames && frames.length > 0) {
                    maxBurstLength = Math.max(maxBurstLength, frames.length);
                    validBursts[Number(key)] = frames.map(f => Buffer.from(f.split(';base64,').pop() || '', 'base64'));
                }
            }

            if (maxBurstLength === 0) return '';

            // Target: 9s @ 60fps = 540 frames, but we only generate base frames and loop them in ffmpeg!
            let maxFrames = maxBurstLength;

            const framePaths: string[] = [];

            // 3. Generate Composite Frames
            for (let f = 0; f < maxFrames; f++) {
                const compositeLayers: sharp.OverlayOptions[] = [];

                // Add Photo Layers
                if (template.frames) {
                    for (let i = 0; i < template.frames.length; i++) {
                        const frame = template.frames[i];
                        const frameBurst = validBursts[i];

                        let photoBuffer: Buffer;
                        if (frameBurst && frameBurst.length > 0) {
                            photoBuffer = frameBurst[f % frameBurst.length];
                        } else {
                            photoBuffer = await sharp({
                                create: { width: 100, height: 100, channels: 4, background: { r: 200, g: 200, b: 200, alpha: 1 } }
                            }).png().toBuffer();
                        }

                        const scaleX = width / (metadata.width || width);
                        const scaleY = height / (metadata.height || height);

                        const targetW = Math.round(frame.width * scaleX);
                        const targetH = Math.round(frame.height * scaleY);
                        const targetX = Math.round(frame.x * scaleX);
                        const targetY = Math.round(frame.y * scaleY);

                        let sharpPhoto = sharp(photoBuffer)
                            .resize(targetW, targetH, { fit: 'cover' });

                        // Apply rotation
                        if (frame.angle) {
                            sharpPhoto = sharpPhoto.rotate(frame.angle);
                        }

                        // Apply filters
                        if (options) {
                            if (options.grayscale) sharpPhoto = sharpPhoto.grayscale();
                            const b = options.brightness ?? 1;
                            const c = options.contrast ?? 1;
                            if (b !== 1) sharpPhoto = sharpPhoto.modulate({ brightness: b });
                            if (c !== 1) sharpPhoto = sharpPhoto.linear(c, -(128 * c) + 128);
                        }

                        // Handle Shapes and Masks
                        const maskOverlay = await this.getMaskOverlay({
                            ...frame,
                            width: targetW,
                            height: targetH
                        });
                        if (maskOverlay) {
                            sharpPhoto = sharpPhoto.composite([{ input: maskOverlay, blend: 'dest-in' }]);
                        }

                        const resizedPhoto = await sharpPhoto.png().toBuffer();
                        compositeLayers.push({ input: resizedPhoto, left: targetX, top: targetY });
                    }
                }

                compositeLayers.push({ input: resizedBg, top: 0, left: 0 });
                compositeLayers.push(...preparedStickers);

                const framePath = path.join(tempDir, `comp-${f.toString().padStart(3, '0')}.jpg`);
                const base = sharp({
                    create: { width, height, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } }
                });

                await base.composite(compositeLayers).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toFile(framePath);
                framePaths.push(`comp-${f.toString().padStart(3, '0')}.jpg`);

                if (onProgress) {
                    // Frame generation: 20% to 70%
                    const frameProgress = 20 + Math.round(((f + 1) / maxFrames) * 50);
                    onProgress(frameProgress);
                }
            }

            console.log(`[ImageService] Composite frames generated. Generating concat.txt...`);

            // Target: 9s @ 30fps = 270 frames
            const TARGET_FPS = 30;
            const TARGET_DURATION_SEC = 9;
            const TOTAL_FRAMES = TARGET_FPS * TARGET_DURATION_SEC;
            const frameDuration = (1 / TARGET_FPS).toFixed(5);

            let concatContent = '';
            for (let i = 0; i < TOTAL_FRAMES; i++) {
                concatContent += `file '${framePaths[i % framePaths.length]}'\n`;
                concatContent += `duration ${frameDuration}\n`;
            }
            if (framePaths.length > 0) {
                concatContent += `file '${framePaths[(TOTAL_FRAMES - 1) % framePaths.length]}'\n`;
            }

            const concatTxtPath = path.join(tempDir, 'concat.txt');
            await fs.writeFile(concatTxtPath, concatContent);

            return new Promise((resolve, reject) => {
                ffmpeg()
                    .input(concatTxtPath)
                    .inputOptions(['-f concat', '-safe 0'])
                    .outputOptions([
                        '-c:v libx264',
                        '-crf 28',
                        '-preset veryfast', // Use veryfast for good compression/speed ratio
                        '-threads 2', // Limit threads per ffmpeg instance
                        '-vsync vfr',
                        '-vf scale=720:-2', // Resize to web-friendly width
                        '-pix_fmt yuv420p',
                        '-movflags +faststart',
                        '-y'
                    ])
                    .output(outputPath)
                    .on('progress', (info: any) => {
                        if (onProgress && info.percent) {
                            // FFMPEG encoding: 70% to 95%
                            const ffmpegProgress = 70 + Math.round((info.percent / 100) * 25);
                            onProgress(Math.min(95, ffmpegProgress));
                        }
                    })
                    .on('end', async () => {
                        try {
                            if (onProgress) onProgress(100);
                            const buf = await fs.readFile(outputPath);
                            const b64 = `data:video/mp4;base64,${buf.toString('base64')}`;
                            await fs.rm(tempDir, { recursive: true, force: true });
                            resolve(b64);
                        } catch (e) { reject(e); }
                    })
                    .on('error', (err: any) => {
                        console.error("ffmpeg composite error", err);
                        reject(err);
                    })
                    .run();
            });

        } catch (error) {
            console.error('[ImageService] Composite MP4 failed:', error);
            return '';
        }
    }
}



export const imageService = new ImageService();
