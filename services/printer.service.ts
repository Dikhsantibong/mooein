import { exec } from 'child_process';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';

export class PrinterService {
    async printBase64(base64Data: string): Promise<boolean> {
        try {
            const base64Image = base64Data.split(';base64,').pop();
            if (!base64Image) throw new Error('Invalid image data');

            const tempPath = path.join(os.tmpdir(), `print-${Date.now()}.png`);
            await fs.writeFile(tempPath, Buffer.from(base64Image, 'base64'));

            const defaultPrinter = process.platform === 'win32' ? await this.getDefaultPrinter() : '';
            console.log(`[PrinterService] Default Printer: ${defaultPrinter}`);

            // Use our custom PowerShell script for robust A3 printing
            // In production, resources are in resources/resources/print_a3.ps1 relative to the executable
            // but commonly electron-builder puts extraResources in resources/
            // Let's check if we're packaged.
            // We need to import 'app' from electron, but this service might be imported in renderer too?
            // Actually, printer.service is likely only used in main process.
            // Let's use a dynamic require or check process.type if needed, but for now we assume main process.
            
            let scriptPath;
             // We can detect if we are in production by checking for app.isPackaged (requires import) or checking the path
             // A common way without importing 'app' (to avoid issues if this file is shared) is checking for 'electron' in process.versions
            
            const isPackaged = process.mainModule?.filename.indexOf('app.asar') !== -1 || /node_modules[\\/]electron[\\/]/.test(process.execPath) === false;

            if (isPackaged) {
                // In production, extraResources puts files in resources/ folder next to the executable (or inside Contents/Resources on Mac)
                // process.resourcesPath points to that folder.
                scriptPath = path.join(process.resourcesPath, 'resources', 'print_a3.ps1');
            } else {
                 scriptPath = path.join(process.cwd(), 'resources', 'print_a3.ps1');
            }

            console.log(`[PrinterService] Script Path: ${scriptPath}`);
            const command = process.platform === 'win32'
                ? `powershell -ExecutionPolicy Bypass -File "${scriptPath}" -ImagePath "${tempPath}" -PrinterName "${defaultPrinter}"`
                : `lp -o media=A3 "${tempPath}"`;

            console.log(`[PrinterService] Executing: ${command}`);

            return new Promise((resolve) => {
                exec(command, (error, stdout, stderr) => {
                    if (error) {
                        console.error('Print failed:', error);
                        console.error('Stderr:', stderr);
                        resolve(false);
                    } else {
                        console.log('Print job sent:', stdout);
                        resolve(true);
                    }
                });
            });
        } catch (error) {
            console.error('Printing error:', error);
            return false;
        }
    }

    async getDefaultPrinter(): Promise<string> {
        return new Promise((resolve) => {
             if (process.platform === 'win32') {
                exec('powershell -Command "Get-CimInstance Win32_Printer | Where-Object { $_.Default } | Select-Object -ExpandProperty Name"', (err, stdout) => {
                    if (err) {
                        resolve('');
                    } else {
                        resolve(stdout.trim());
                    }
                });
             } else {
                 resolve('');
             }
        });
    }
}

export const printerService = new PrinterService();
