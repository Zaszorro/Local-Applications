// lib/nodes/JobAMERender.ts
import Node from "../Node";
import axios from "axios";
import { spawn } from "child_process";
import fs from "fs/promises";
import * as fsSync from "fs";
import path from "path";

type InputType = "STRING" | "STRING_PASSWORD" | "NUMBER" | "BOOLEAN";
type OutputType = "NUMBER" | "STRING" | "STRING_MAP" | "STRING_ARRAY";

enum InputName {
    APPLICATION_PATH = "AME application path",
    SOURCE_FILE = "Source file",
    DESTINATION_FILE = "Destination file",
    PRESET_PATH = "EPR path",
    RENDER_MESSAGE = "Render message",
    RENDER_DONE_MESSAGE = "Render done message",
    RENDER_IN_TO_OUT = "Render IN to OUT",
    KILL_WHEN_DONE = "Kill AME when done",
}

enum OutputName {
    MESSAGE = "Message",
    DESTINATION = "Destination file",
}

const PANEL_BASE_URL = "http://127.0.0.1:4714";
const WAIT_FOR_PANEL_SECONDS = 128;
const PROGRESS_TIMEOUT_SECONDS = 2100;
const PROGRESS_POLL_INTERVAL_MS = 1000;
const FORMAT_LOOKUP: Record<string, string> = {
    "1313424203-1094796064": "AAC",
    "1061109567-1463899717": "Waveform Audio",
    "1061109567-1146116128": "DPX",
    "1061109567-1297101600": "MP3",
    "1280266825-1836082994": "MPEG2",
    "1061109567-1414547779": "Targa",
    "1699043410-1866815570": "OpenEXR",
    "1095971121-1297625393": "AS-11",
    "1313424203-1211250242": "H.264 Blu-ray",
    "1061109567-1246774599": "JPEG",
    "1280266825-1685480480": "MPEG2-DVD",
    "1345473880-1297630752": "P2-Film",
    "1313424203-1297101856": "MPEG4",
    "1480868673-1297630808": "MXF OP1a",
    "1297630752-1246582854": "JPEG 2000 MXF OP1a",
    "1280266825-1835164704": "MPEG2 Blu-ray",
    "1313424203-1211250228": "H.264",
    "1061109567-1299148630": "QuickTime",
    "1061109567-1414088262": "TIFF",
    "1095971120-1297625392": "AS-10",
    "1146373451-1145262175": "Wraptor DCP",
    "1061109567-1347307296": "PNG",
    "1297630752-1145919558": "DNxHR/DNxHD MXF OP1a",
    "1061109567-1095321158": "AIFF",
    // Some entries only define the class id without the file type suffix.
    "1313424203": "AAC",
    "1061109567": "QuickTime",
};

interface AmeJobPayload {
    jobId: string;
    projectPath: string;
    destinationFile: string;
    format: string;
    presetPath: string;
    dynamicLinkGUID: string;
    inPoint: string;
    outPoint: string;
    inToOut: boolean;
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pingPanel(): Promise<void> {
    await axios.get(`${PANEL_BASE_URL}/ping`, { timeout: 1000 });
}

async function isPanelReachable(): Promise<boolean> {
    try {
        await pingPanel();
        return true;
    } catch {
        return false;
    }
}

function normalizePathForAme(p: string): string {
    return p.replace(/\\/g, "/");
}

function normalizeSourcePath(source: string): string {
    return source.replace(/\\\\\?\\UNC\\/gi, "\\\\");
}

function sanitizeString(input: unknown, fallback = ""): string {
    const value = input === undefined || input === null ? fallback : String(input);
    return value.trim();
}

async function pathExists(targetPath: string): Promise<boolean> {
    try {
        await fs.access(targetPath);
        return true;
    } catch {
        return false;
    }
}

async function ensureDirectoryWritable(dirPath: string): Promise<void> {
    await fs.mkdir(dirPath, { recursive: true });
    await fs.access(dirPath, fsSync.constants.W_OK);
}

function buildQuitCommand(appPath: string | undefined) {
    const platform = process.platform;

    if (platform === "win32") {
        let imageName = "Adobe Media Encoder.exe";

        if (appPath) {
            const base = path.basename(appPath);
            if (base && base.toLowerCase().endsWith(".exe")) {
                imageName = base;
            }
        }

        return {
            cmd: "cmd",
            args: ["/c", "taskkill", "/IM", imageName, "/T"],
        };
    }

    if (platform === "darwin") {
        let appName = "Adobe Media Encoder";

        if (appPath) {
            const base = path.basename(appPath);
            if (base && base.toLowerCase().endsWith(".app")) {
                appName = base.substring(0, base.length - 4);
            }
        }

        return {
            cmd: "osascript",
            args: ["-e", `tell application "${appName}" to quit`],
        };
    }

    const match = appPath && appPath.trim().length > 0 ? appPath : "Adobe Media Encoder";
    return {
        cmd: "pkill",
        args: ["-f", match],
    };
}

function adjustDestinationCase(destination: string): string {
    if (!destination) {
        return destination;
    }
    if (fsSync.existsSync(destination)) {
        return destination;
    }
    const ext = path.extname(destination);
    if (!ext) {
        return destination;
    }
    const dir = path.dirname(destination);
    const base = path.basename(destination, ext);
    const candidate = path.join(dir, `${base}${ext.toUpperCase()}`);
    if (fsSync.existsSync(candidate)) {
        return candidate;
    }
    return destination;
}

function logSafe(logger: Node["wave"]["logger"], message: string): void {
    try {
        logger.addNodeLog(`[JobAMERender] ${message}`);
    } catch {
        // logging is best-effort
    }
}

export default class JobAMERender extends Node {
    specification = {
        specVersion: 2,
        name: "Job AME Render",
        originalName: "Job AME Render Action V2",
        description:
            "Renders the provided source file with Adobe Media Encoder by sending a job to the Helmut AME panel extension and waits until the render finishes.",
        kind: "NODE",
        category: "Local Applications",
        color: "node-blue",
        version: { major: 1, minor: 0, patch: 0, changelog: ["Initial release"] },
        author: {
            name: "David Merzenich",
            company: "MoovIT SP",
            email: "d.merzenich@moovit-sp.com",
        },
        inputs: [
            {
                name: InputName.APPLICATION_PATH,
                description: "Absolute path to the Adobe Media Encoder application (.app on macOS or .exe on Windows).",
                type: "STRING" as InputType,
                example: "/Applications/Adobe Media Encoder 2024/Adobe Media Encoder 2024.app",
                mandatory: true,
            },
            {
                name: InputName.SOURCE_FILE,
                description:
                    "Full path to the source file including filename and extension. Can contain a ';' separated list for stitch scenarios.",
                type: "STRING" as InputType,
                example: "{job.source}",
                mandatory: true,
            },
            {
                name: InputName.DESTINATION_FILE,
                description:
                    "Full path to the destination file including the filename (AME adds the final extension based on the preset). The parent folder must exist and be writable.",
                type: "STRING" as InputType,
                example: "/Volumes/Destination_Folder_Name/my_file",
                mandatory: true,
            },
            {
                name: InputName.PRESET_PATH,
                description: "Full path to the AME .epr file that should be used for the render.",
                type: "STRING" as InputType,
                example: "/Volumes/Config/Templates/EPR/myhighresepr.epr",
                mandatory: true,
            },
            {
                name: InputName.RENDER_MESSAGE,
                description: "Dashboard message shown while the render is running.",
                type: "STRING" as InputType,
                example: "Rendering with AME as user '{user.name}'",
                mandatory: false,
            },
            {
                name: InputName.RENDER_DONE_MESSAGE,
                description: "Dashboard message shown once AME finishes successfully.",
                type: "STRING" as InputType,
                example: "Rendering with AME as user '{user.name}' has been successful.",
                mandatory: false,
            },
            {
                name: InputName.RENDER_IN_TO_OUT,
                description: "When enabled, AME uses the job's IN and OUT markers as render boundaries.",
                type: "BOOLEAN" as InputType,
                example: false,
                mandatory: false,
            },
            {
                name: InputName.KILL_WHEN_DONE,
                description: "If true the node terminates AME after rendering completed.",
                type: "BOOLEAN" as InputType,
                example: false,
                mandatory: false,
            },
        ],
        outputs: [
            {
                name: OutputName.MESSAGE,
                description: "Status or error message describing the outcome of the AME render.",
                type: "STRING" as OutputType,
                example: "Rendering with AME as user 'john.doe' has been successful.",
            },
            {
                name: OutputName.DESTINATION,
                description: "Absolute path of the rendered file returned by AME.",
                type: "STRING" as OutputType,
                example: "/Volumes/Destination_Folder_Name/my_file.mov",
            },
        ],
    };

    async execute(): Promise<void> {
        const {
            amePath,
            sourceFile,
            destinationFile,
            presetPath,
            renderMsg,
            renderDoneMsg,
            inToOut,
            postKillAME,
        } = await this.readAndValidateInputs();

        const jobId = this.tryResolveValue("{job.id}") ?? this.wave.general.getNodeUuid();
        const inPoint = this.tryResolveValue("{job.inPointMarker}") ?? "0";
        const outPoint = this.tryResolveValue("{job.outPointMarker}") ?? "0";
        const assetNodeId = this.tryResolveValue("{job.assetNodeId}");
        const dynamicLinkGuid = this.buildDynamicLinkGuid(sourceFile, assetNodeId);

        logSafe(this.wave.logger, `Preparing AME job ${jobId} with preset "${presetPath}".`);

        await this.ensureAmePanelReachable(amePath);

        const format = await this.readFormatFromEpr(presetPath);
        const ameJobPayload: AmeJobPayload = {
            jobId,
            projectPath: sourceFile,
            destinationFile,
            format,
            presetPath,
            dynamicLinkGUID: dynamicLinkGuid,
            inPoint: inPoint ?? "0",
            outPoint: outPoint ?? "0",
            inToOut,
        };

        const jobResponse = await this.sendJobToAme(ameJobPayload);
        if (jobResponse.trim().toLowerCase() !== jobId.trim().toLowerCase()) {
            const errorMsg = `Could not add job to AME: ${jobResponse}`;
            this.wave.outputs.setOutput(OutputName.MESSAGE, errorMsg);
            throw new Error(errorMsg);
        }
        logSafe(this.wave.logger, `Job ${jobId} accepted by AME panel.`);

        await this.startAmeBatch();
        logSafe(this.wave.logger, "Requested AME batch start.");

        const finalPath = await this.monitorAmeJob(jobId, destinationFile, renderMsg, renderDoneMsg);

        this.wave.outputs.setOutput(OutputName.MESSAGE, renderDoneMsg);
        this.wave.outputs.setOutput(OutputName.DESTINATION, finalPath);
        logSafe(this.wave.logger, `AME finished job ${jobId} -> ${finalPath}`);

        if (postKillAME) {
            await this.killAmeProcess(amePath);
        }
    }

    private async readAndValidateInputs() {
        const amePathRaw = this.wave.inputs.getInputValueByInputName(InputName.APPLICATION_PATH);
        const sourceRaw = this.wave.inputs.getInputValueByInputName(InputName.SOURCE_FILE);
        const destinationRaw = this.wave.inputs.getInputValueByInputName(InputName.DESTINATION_FILE);
        const presetRaw = this.wave.inputs.getInputValueByInputName(InputName.PRESET_PATH);
        const renderMsgRaw = this.wave.inputs.getInputValueByInputName(InputName.RENDER_MESSAGE);
        const renderDoneMsgRaw = this.wave.inputs.getInputValueByInputName(InputName.RENDER_DONE_MESSAGE);
        const inToOutRaw = this.wave.inputs.getInputValueByInputName(InputName.RENDER_IN_TO_OUT);
        const killRaw = this.wave.inputs.getInputValueByInputName(InputName.KILL_WHEN_DONE);

        const amePath = sanitizeString(amePathRaw);
        const source = normalizeSourcePath(sanitizeString(sourceRaw));
        const destination = sanitizeString(destinationRaw);
        const presetPath = sanitizeString(presetRaw);
        const renderMsg =
            sanitizeString(renderMsgRaw) || "Rendering with AME as user '{user.name}'";
        const renderDoneMsg =
            sanitizeString(renderDoneMsgRaw) ||
            "Rendering with AME as user '{user.name}' has been successful.";
        const inToOut = Boolean(inToOutRaw);
        const postKillAME = Boolean(killRaw);

        if (!amePath) {
            throw new Error("Missing AME application path");
        }
        if (!source) {
            throw new Error("Missing source file");
        }
        if (!destination) {
            throw new Error("Missing destination file");
        }
        if (!presetPath) {
            throw new Error("Missing preset path");
        }

        if (!(await pathExists(amePath))) {
            throw new Error("AME path does not exist");
        }

        if (!source.includes(";") && !(await pathExists(source))) {
            throw new Error(`Source file not found: ${source}`);
        }

        if (!(await pathExists(presetPath))) {
            throw new Error(`Preset path not found: ${presetPath}`);
        }

        const destinationDir = path.dirname(destination);
        await ensureDirectoryWritable(destinationDir);

        return {
            amePath,
            sourceFile: source,
            destinationFile: destination,
            presetPath,
            renderMsg,
            renderDoneMsg,
            inToOut,
            postKillAME,
        };
    }

    private tryResolveValue(token: string): string | undefined {
        try {
            const result = this.wave.general.resolveValue(token);
            if (result === undefined || result === null) {
                return undefined;
            }
            return String(result);
        } catch {
            return undefined;
        }
    }

    private buildDynamicLinkGuid(sourceFile: string, assetNodeId?: string): string {
        if (assetNodeId && assetNodeId.trim().length > 0) {
            return assetNodeId.trim();
        }
        const base = path.basename(sourceFile);
        const nameWithoutExt = base.replace(path.extname(base), "");
        const guid = nameWithoutExt.split("_")[0];
        return guid || "auto";
    }

    private async ensureAmePanelReachable(appPath: string): Promise<void> {
        if (await isPanelReachable()) {
            logSafe(this.wave.logger, "AME panel already reachable.");
            return;
        }

        logSafe(this.wave.logger, "AME panel not reachable, attempting to launch application.");
        await this.launchAme(appPath);

        const deadline = Date.now() + WAIT_FOR_PANEL_SECONDS * 1000;

        while (Date.now() < deadline) {
            if (await isPanelReachable()) {
                logSafe(this.wave.logger, "AME panel became reachable after launch.");
                return;
            }
            if (this.wave.general.isCanceled()) {
                throw new Error("Execution canceled while waiting for AME.");
            }
            await sleep(PROGRESS_POLL_INTERVAL_MS);
        }

        throw new Error(`Could not reach AME panel on ${PANEL_BASE_URL}/ping within ${WAIT_FOR_PANEL_SECONDS} seconds.`);
    }

    private async launchAme(appPath: string): Promise<void> {
        try {
            const platform = process.platform;
            if (platform === "darwin") {
                const child = spawn("open", ["-a", appPath], {
                    detached: true,
                    stdio: "ignore",
                });
                child.unref();
                return;
            }
            if (platform === "win32") {
                const child = spawn("cmd", ["/c", "start", "", appPath], {
                    detached: true,
                    stdio: "ignore",
                });
                child.unref();
                return;
            }
            const child = spawn(appPath, [], {
                detached: true,
                stdio: "ignore",
            });
            child.unref();
        } catch (err) {
            throw new Error(
                `Failed to start AME with the provided application path: ${(err as Error).message || String(err)}`
            );
        }
    }

    private async sendJobToAme(payload: AmeJobPayload): Promise<string> {
        try {
            const normalized = {
                ...payload,
                presetPath: normalizePathForAme(payload.presetPath),
                destinationFile: normalizePathForAme(payload.destinationFile),
                projectPath: normalizePathForAme(payload.projectPath),
            };
            logSafe(this.wave.logger, `POST /addJob -> ${JSON.stringify({ ...normalized, projectPath: normalized.projectPath.slice(0, 200) })}`);
            const response = await axios.post(`${PANEL_BASE_URL}/addJob`, normalized, {
                timeout: 10_000,
            });
            return String(response.data ?? "");
        } catch (err) {
            throw new Error(
                `Failed sending job to AME: ${(err as Error).message || String(err)}`
            );
        }
    }

    private async startAmeBatch(): Promise<void> {
        try {
            await axios.get(`${PANEL_BASE_URL}/startBatch`, { timeout: 5000 });
        } catch (err) {
            throw new Error(`Could not start batch in AME: ${(err as Error).message || String(err)}`);
        }
    }

    private async monitorAmeJob(
        jobId: string,
        configuredDestination: string,
        runningMessage: string,
        doneMessage: string
    ): Promise<string> {
        let lastProgress = 0;
        let idleSeconds = 0;
        let currentDestination = configuredDestination;

        while (true) {
            if (this.wave.general.isCanceled()) {
                await this.clearAmeJob(jobId);
                throw new Error("Execution canceled.");
            }

            const response = await this.getAmeProgress(jobId);
            const [statusRaw, progressRaw, ...rest] = response.split(":");
            const status = (statusRaw ?? "").toUpperCase();
            const progress = Number(progressRaw ?? "0");
            const payload = rest.join(":");
            logSafe(this.wave.logger, `Panel progress -> status=${status} progress=${progress} payload="${payload}"`);

            if (!Number.isFinite(progress) || progress < 0) {
                idleSeconds += 1;
            } else if (progress > lastProgress) {
                idleSeconds = 0;
                lastProgress = progress;
                this.wave.logger.updateProgressAndMessage(progress, runningMessage);
            } else {
                idleSeconds += 1;
            }

            if (idleSeconds >= PROGRESS_TIMEOUT_SECONDS) {
                await this.clearAmeJob(jobId);
                const err =
                    "AME render timed out without reporting progress (waited ~35 minutes).";
                this.wave.outputs.setOutput(OutputName.MESSAGE, err);
                throw new Error(err);
            }

            if (status === "FAILED") {
                await this.clearAmeJob(jobId);
                const failureMessage = payload ? `AME failed: ${payload}` : "AME failed without details.";
                this.wave.outputs.setOutput(OutputName.MESSAGE, failureMessage);
                throw new Error(failureMessage);
            }

            if (status === "STOPPED") {
                await this.clearAmeJob(jobId);
                const failureMessage = payload
                    ? `AME stopped the batch before finishing the job. Details: ${payload}`
                    : "AME stopped the batch before finishing the job.";
                this.wave.outputs.setOutput(OutputName.MESSAGE, failureMessage);
                throw new Error(failureMessage);
            }

            if (status === "FINISHED") {
                currentDestination = payload ? adjustDestinationCase(payload.trim()) : configuredDestination;
                this.wave.logger.updateProgressAndMessage(100, doneMessage);
                return currentDestination;
            }

            await sleep(PROGRESS_POLL_INTERVAL_MS);
        }
    }

    private async getAmeProgress(jobId: string): Promise<string> {
        try {
            const response = await axios.get(`${PANEL_BASE_URL}/getProgress`, {
                params: { id: jobId },
                timeout: 5000,
            });
            const data = typeof response.data === "string" ? response.data : String(response.data ?? "");
            return data;
        } catch {
            return "-1:-1";
        }
    }

    private async clearAmeJob(jobId: string): Promise<void> {
        try {
            await axios.get(`${PANEL_BASE_URL}/cancelJob`, {
                params: { id: jobId },
                timeout: 2000,
            });
        } catch {
            // ignore
        }
        try {
            await axios.get(`${PANEL_BASE_URL}/stopBatch`, { timeout: 2000 });
        } catch {
            // ignore
        }
        try {
            await axios.get(`${PANEL_BASE_URL}/clearBatch`, { timeout: 2000 });
        } catch {
            // ignore
        }
    }

    private async killAmeProcess(appPath: string): Promise<void> {
        const { cmd, args } = buildQuitCommand(appPath);
        try {
            const child = spawn(cmd, args, {
                detached: false,
                stdio: "ignore",
            });
            await new Promise<void>((resolve) => {
                child.on("close", () => resolve());
                child.on("exit", () => resolve());
                child.on("error", () => resolve());
            });
        } catch {
            // Best effort only.
        }
    }

    private async readFormatFromEpr(eprPath: string): Promise<string> {
        const content = await fs.readFile(eprPath, "utf8");
        let exporterClass = "";
        let exporterFileType = "";
        for (const rawLine of content.split(/\r?\n/)) {
            const line = rawLine.trim();
            if (!line) {
                continue;
            }
            if (line.includes("ExporterClassID")) {
                exporterClass = this.extractTagValue(line) ?? exporterClass;
            } else if (line.includes("ExporterFileType")) {
                exporterFileType = this.extractTagValue(line) ?? exporterFileType;
            }
        }
        if (!exporterClass) {
            throw new Error("Could not determine ExporterClassID from EPR file.");
        }
        const keyWithFileType = exporterFileType ? `${exporterClass}-${exporterFileType}` : exporterClass;
        const format = FORMAT_LOOKUP[keyWithFileType] ?? FORMAT_LOOKUP[exporterClass];
        if (!format) {
            throw new Error("Could not derive format information from EPR file.");
        }
        return format;
    }

    private extractTagValue(line: string): string | undefined {
        const match = line.match(/<.*?>(.*?)<\/.*?>/);
        return match?.[1];
    }
}
