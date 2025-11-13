::wavedoc
---
title: Job Premiere Shutdown
description: |
  Attempts a best-effort shutdown of Adobe Premiere Pro on Windows or macOS by issuing OS-specific quit or kill commands.
inputs:
  - name: Premiere Pro application path
    description: |
      Optional absolute path to the Adobe Premiere Pro application (.app on macOS or .exe on Windows).
      When provided, the node uses it to more precisely target the correct Premiere Pro instance when multiple versions are installed.
    type: STRING
    mandatory: false
    example:
      - name: macOS
        value: /Applications/Adobe Premiere Pro 2024/Adobe Premiere Pro 2024.app
      - name: Windows
        value: C:\Program Files\Adobe\Adobe Premiere Pro 2024\Adobe Premiere Pro.exe
outputs:
  - name: Message
    description: |
      Status message describing which operating system command was used to request Premiere Pro shutdown and whether an error was detected while spawning the command.
    type: STRING
    example:
      - name: Requested
        value: Requested Adobe Premiere Pro to quit using "cmd /c taskkill /IM Adobe Premiere Pro.exe /T".
      - name: Error
        value: Tried to request Adobe Premiere Pro shutdown but got an error: <message>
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
