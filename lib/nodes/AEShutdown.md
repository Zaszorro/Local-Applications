::wavedoc
---
title: Job AE Shutdown
description: |
  Attempts a best-effort shutdown of Adobe After Effects on Windows or macOS by issuing OS-specific quit or kill commands.
inputs:
  - name: After Effects application path
    description: |
      Optional absolute path to the Adobe After Effects application (.app on macOS or .exe on Windows).
      When provided, the node uses it to more precisely target the correct After Effects instance when multiple versions are installed.
    type: STRING
    mandatory: false
    example:
      - name: macOS
        value: /Applications/Adobe After Effects 2024/Adobe After Effects 2024.app
      - name: Windows
        value: C:\Program Files\Adobe\Adobe After Effects 2024\Support Files\AfterFX.exe
outputs:
  - name: Message
    description: |
      Status message describing which operating system command was used to request After Effects shutdown and whether an error was detected while spawning the command.
    type: STRING
    example:
      - name: Requested
        value: Requested After Effects to quit using "osascript -e 'tell application \"Adobe After Effects 2024\" to quit'".
      - name: Error
        value: Tried to request After Effects shutdown but got an error: <message>
connectors:
  - name: Success
    description: |
      Triggered when the shutdown command has been issued to the operating system. The node always reports best-effort shutdown.
  - name: Fail
    description: |
      Triggered when an unexpected internal error occurs while spawning the shutdown command.
    causes:
      - name: Execution Error
        description: |
          The shutdown command could not be spawned or executed by the operating system.
---
::
