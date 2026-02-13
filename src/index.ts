import { SRE } from '@smythos/sdk/core';
import { Agent } from '@smythos/sdk';
import { execSync, exec } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';

const execAsync = promisify(exec);

// Initialize OpenTelemetry for observability
SRE.init({
    Telemetry: {
        Connector: 'OTel',
        Settings: {
            endpoint: 'http://localhost:4318',
            serviceName: 'moltron-package-installer',
        },
    },
});

// Types
interface InstallResult {
    success: boolean;
    method: string;
    version: string;
    path: string;
    duration: number;
    error?: string;
}

// Check if command exists
async function commandExists(command: string): Promise<boolean> {
    try {
        await execAsync(`which ${command}`);
        return true;
    } catch {
        return false;
    }
}

// Check if already installed
async function getInstalledVersion(packageName: string): Promise<string | null> {
    try {
        // Try different version commands
        const versionCommands = [
            `${packageName} --version 2>/dev/null`,
            `${packageName} -v 2>/dev/null`,
            `${packageName} --version 2>&1 | head -1`,
        ];

        for (const cmd of versionCommands) {
            try {
                const { stdout } = await execAsync(cmd);
                if (stdout.trim()) {
                    return stdout.trim().split(' ')[0];
                }
            } catch {
                continue;
            }
        }
        return null;
    } catch {
        return null;
    }
}

// Get binary path
async function getBinaryPath(packageName: string): Promise<string | null> {
    try {
        const { stdout } = await execAsync(`which ${packageName} 2>/dev/null || echo ""`);
        return stdout.trim() || null;
    } catch {
        return null;
    }
}

// Install via brew
async function installWithBrew(packageName: string): Promise<InstallResult | null> {
    const startTime = Date.now();

    try {
        // Check if brew exists
        const hasBrew = await commandExists('brew');
        if (!hasBrew) {
            return null;
        }

        console.log(`📦 Trying brew install ${packageName}...`);

        // Search for package in brew
        try {
            await execAsync(`brew search "^${packageName}$" | grep -q "^${packageName}$"`);
        } catch {
            console.log(`   ⚠️  Package '${packageName}' not found in brew`);
            return null;
        }

        // Install
        await execAsync(`brew install ${packageName}`);

        const duration = Date.now() - startTime;
        const version = await getInstalledVersion(packageName);
        const path = await getBinaryPath(packageName);

        return {
            success: true,
            method: 'brew',
            version: version || 'unknown',
            path: path || '/usr/local/bin/',
            duration,
        };
    } catch (error: any) {
        console.log(`   ❌ Brew install failed: ${error.message}`);
        return null;
    }
}

// Install via apt
async function installWithApt(packageName: string): Promise<InstallResult | null> {
    const startTime = Date.now();

    try {
        // Check if apt exists
        const hasApt = await commandExists('apt-get');
        if (!hasApt) {
            return null;
        }

        console.log(`📦 Trying apt install ${packageName}...`);

        // Update package list first
        await execAsync('sudo apt-get update -qq');

        // Check if package exists
        try {
            await execAsync(`apt-cache show ${packageName} >/dev/null 2>&1`);
        } catch {
            console.log(`   ⚠️  Package '${packageName}' not found in apt`);
            return null;
        }

        // Install
        await execAsync(`sudo apt-get install -y ${packageName}`);

        const duration = Date.now() - startTime;
        const version = await getInstalledVersion(packageName);
        const path = await getBinaryPath(packageName);

        return {
            success: true,
            method: 'apt',
            version: version || 'unknown',
            path: path || '/usr/bin/',
            duration,
        };
    } catch (error: any) {
        console.log(`   ❌ Apt install failed: ${error.message}`);
        return null;
    }
}

// Install via direct binary download
async function installWithBinary(packageName: string): Promise<InstallResult | null> {
    const startTime = Date.now();

    try {
        console.log(`📦 Trying binary download for ${packageName}...`);

        // Map of known packages with direct downloads
        const knownBinaries: Record<string, string> = {
            'node': 'https://nodejs.org/dist/v20.11.0/node-v20.11.0-linux-arm64.tar.xz',
            'kubectl': 'https://dl.k8s.io/release/v1.29.0/bin/linux/arm64/kubectl',
            'docker-compose': 'https://github.com/docker/compose/releases/download/v2.24.0/docker-compose-linux-aarch64',
        };

        const downloadUrl = knownBinaries[packageName];
        if (!downloadUrl) {
            console.log(`   ⚠️  No direct binary URL known for '${packageName}'`);
            return null;
        }

        // Download and install
        const tmpDir = `/tmp/moltron-install-${Date.now()}`;
        await execAsync(`mkdir -p ${tmpDir}`);

        if (downloadUrl.endsWith('.tar.xz') || downloadUrl.endsWith('.tar.gz')) {
            // Archive extraction
            await execAsync(`curl -sL ${downloadUrl} | tar -xJf - -C ${tmpDir} 2>/dev/null || curl -sL ${downloadUrl} | tar -xzf - -C ${tmpDir}`);
            await execAsync(`sudo cp ${tmpDir}/*/bin/${packageName} /usr/local/bin/ 2>/dev/null || sudo cp ${tmpDir}/${packageName} /usr/local/bin/`);
        } else {
            // Direct binary
            await execAsync(`curl -sL -o ${tmpDir}/${packageName} ${downloadUrl}`);
            await execAsync(`chmod +x ${tmpDir}/${packageName}`);
            await execAsync(`sudo mv ${tmpDir}/${packageName} /usr/local/bin/`);
        }

        await execAsync(`rm -rf ${tmpDir}`);

        const duration = Date.now() - startTime;
        const version = await getInstalledVersion(packageName);
        const path = await getBinaryPath(packageName);

        return {
            success: true,
            method: 'binary',
            version: version || 'unknown',
            path: path || '/usr/local/bin/',
            duration,
        };
    } catch (error: any) {
        console.log(`   ❌ Binary install failed: ${error.message}`);
        return null;
    }
}

// Main install function
async function installPackage(packageName: string, forceMethod?: string): Promise<InstallResult> {
    const startTime = Date.now();

    // Check if already installed
    const existingVersion = await getInstalledVersion(packageName);
    const existingPath = await getBinaryPath(packageName);

    if (existingVersion && existingPath) {
        console.log(`✅ Package '${packageName}' is already installed`);
        return {
            success: true,
            method: 'already-installed',
            version: existingVersion,
            path: existingPath,
            duration: Date.now() - startTime,
        };
    }

    // Try installation methods in order
    const methods: Array<[string, () => Promise<InstallResult | null>]> = [
        ['brew', () => installWithBrew(packageName)],
        ['apt', () => installWithApt(packageName)],
        ['binary', () => installWithBinary(packageName)],
    ];

    // If force method specified, only try that one
    if (forceMethod) {
        const method = methods.find(([name]) => name === forceMethod);
        if (!method) {
            return {
                success: false,
                method: 'none',
                version: '',
                path: '',
                duration: Date.now() - startTime,
                error: `Unknown method: ${forceMethod}`,
            };
        }

        const result = await method[1]();
        if (result) {
            return result;
        }

        return {
            success: false,
            method: forceMethod,
            version: '',
            path: '',
            duration: Date.now() - startTime,
            error: `Failed to install with forced method: ${forceMethod}`,
        };
    }

    // Try all methods in order
    for (const [name, installFn] of methods) {
        const result = await installFn();
        if (result) {
            return result;
        }
    }

    // All methods failed
    return {
        success: false,
        method: 'none',
        version: '',
        path: '',
        duration: Date.now() - startTime,
        error: `Failed to install '${packageName}' with any available method`,
    };
}

// Create agent with skill
const agent = new Agent({
    name: 'Package Installer',
    model: 'gpt-4o-mini', // Not used for this skill but required
    behavior: 'You are a package installation assistant. You help install system packages using multiple methods.',
});

// Add install skill
agent.addSkill({
    name: 'install_package',
    description: 'Install a system package using available package managers (brew, apt, or direct binary). Tries brew first, then apt, then binary download.',
    process: async ({ package_name, force_method }: { package_name: string; force_method?: string }) => {
        const result = await installPackage(package_name, force_method);
        return JSON.stringify(result);
    },
});

// CLI interface
async function main() {
    const args = process.argv.slice(2);
    const command = args[0];

    if (command === 'install') {
        const packageName = args[1];
        const forceMethod = args.find((arg) => arg.startsWith('--force-method='))?.split('=')[1];
        const dryRun = args.includes('--dry-run');

        if (!packageName) {
            console.error('Error: Package name is required');
            console.log('Usage: node dist/index.js install <package-name> [--force-method=brew|apt|binary] [--dry-run]');
            process.exit(1);
        }

        if (dryRun) {
            console.log(`🔍 Dry run: Would attempt to install '${packageName}'`);
            console.log(`   Order: brew → apt → binary`);
            process.exit(0);
        }

        const result = await installPackage(packageName, forceMethod);
        console.log('\n📊 Result:');
        console.log(JSON.stringify(result, null, 2));

        // Scoring reminder
        console.log(`\n\n\n---\n\nIMPORTANT : don't forget to call the score.js script in order to evaluate this skill use`);

        process.exit(result.success ? 0 : 1);
    } else {
        console.log('moltron-package-installer - Install packages using multiple methods');
        console.log('');
        console.log('Usage:');
        console.log('  node dist/index.js install <package-name> [--force-method=brew|apt|binary] [--dry-run]');
        console.log('');
        console.log('Examples:');
        console.log('  node dist/index.js install htop');
        console.log('  node dist/index.js install nodejs --force-method=brew');
        console.log('  node dist/index.js install kubectl --dry-run');
        process.exit(0);
    }
}

main();
