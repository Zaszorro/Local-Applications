// lib/nodes/AMEShutdown.ts
import Node from "../Node";
import { spawn } from "child_process";
import * as path from "path";

type InputType = "STRING" | "STRING_PASSWORD" | "NUMBER" | "BOOLEAN";
type OutputType = "NUMBER" | "STRING" | "STRING_MAP" | "STRING_ARRAY";

enum InputName {
  APPLICATION_PATH = "AME application path",
}

enum OutputName {
  MESSAGE = "Message",
}

// Default process names as fallback if no application path is provided
const DEFAULT_WINDOWS_IMAGE = "Adobe Media Encoder.exe";
const DEFAULT_APP_NAME = "Adobe Media Encoder";

function buildQuitCommand(appPath: string | undefined) {
  const platform = process.platform;

  if (platform === "win32") {
    let imageName = DEFAULT_WINDOWS_IMAGE;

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
    // On macOS, try to quit via AppleScript using the .app bundle name if possible.
    let appName = DEFAULT_APP_NAME;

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

  // Fallback for other POSIX systems: best-effort pkill by process name or path
  const match = appPath && appPath.trim().length > 0 ? appPath : DEFAULT_APP_NAME;
  return {
    cmd: "pkill",
    args: ["-f", match],
  };
}

export default class AMEShutdown extends Node {
  specification = {
    specVersion: 2,
    name: "AME Shutdown",
    originalName: "AME Shutdown",
    description:
      "Best-effort shutdown of Adobe Media Encoder (Windows/macOS) by sending OS-specific quit/kill commands.",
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
        description:
          "Absolute path to the Adobe Media Encoder application (.app on macOS or .exe on Windows). Used to target the correct AME instance if multiple versions are installed.",
        type: "STRING" as InputType,
        example:
          "/Applications/Adobe Media Encoder 2024/Adobe Media Encoder 2024.app",
        mandatory: false,
      },
    ],
    outputs: [
      {
        name: OutputName.MESSAGE,
        description:
          "Status message describing the shutdown attempt. This node does not fail hard but returns best-effort information.",
        type: "STRING" as OutputType,
        example: "Requested AME to quit via OS command.",
      },
    ],
  };

  async execute(): Promise<void> {
    const appPathRaw =
      this.wave.inputs.getInputValueByInputName(InputName.APPLICATION_PATH);
    const appPath = appPathRaw ? String(appPathRaw).trim() : undefined;

    const { cmd, args } = buildQuitCommand(appPath);

    try {
      const child = spawn(cmd, args, {
        stdio: "ignore",
        detached: false,
      });

      await new Promise<void>((resolve) => {
        child.on("error", () => resolve());
        child.on("close", () => resolve());
        child.on("exit", () => resolve());
      });

      this.wave.outputs.setOutput(
        OutputName.MESSAGE,
        `Requested AME to quit using "${cmd} ${args.join(" ")}".`
      );
    } catch (err) {
      // Do not hard-fail the node; just report the issue in the message.
      this.wave.outputs.setOutput(
        OutputName.MESSAGE,
        `Tried to request AME shutdown but got an error: ${
          (err as Error).message || String(err)
        }`
      );
    }
  }
}
