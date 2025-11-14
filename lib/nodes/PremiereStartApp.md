::wavedoc
---
title: Job Premiere Start App
description: |
  Starts Adobe Premiere Pro on the local machine and waits until the hidden Premiere panel extension is reachable on http://127.0.0.1:4713/ping.

inputs:
  - name: Premiere Pro application path
    description: |
      Absolute path to the Adobe Premiere Pro application (.app on macOS or .exe on Windows).
    type: STRING
    mandatory: true
    example:
      - name: macOS
        value: /Applications/Adobe Premiere Pro 2024/Adobe Premiere Pro 2024.app
      - name: Windows
        value: C:\Program Files\Adobe\Adobe Premiere Pro 2024\Adobe Premiere Pro.exe

  - name: Enable timeout
    description: |
      Enables or disables timeout while waiting for the hidden Premiere Pro panel extension.
    type: BOOLEAN
    mandatory: false
    default: true
    example:
      - name: Default
        value: true

  - name: Timeout (seconds)
    description: |
      Timeout in seconds used while waiting for the hidden Premiere Pro panel extension when timeout is enabled.
    type: NUMBER
    mandatory: false
    default: 60
    example:
      - name: Default
        value: 60

  - name: Timeout leads to success
    description: |
      Controls whether a timeout is treated as Success or Fail.
    type: BOOLEAN
    mandatory: false
    default: false
    example:
      - name: Typical
        value: false

outputs:
  - name: Message
    description: |
      Human-readable status message describing the outcome of the Premiere Pro start attempt.
    type: STRING
    example:
      - name: Success
        value: Premiere Pro started and hidden panel extension is reachable.
      - name: Already running
        value: Premiere Pro is already running and hidden panel extension is reachable.
      - name: Failure
        value: Premiere Pro could not be started.

connectors:
  - name: Success
    description: |
      Triggered when the application is already running or becomes reachable on its hidden panel /ping endpoint within the configured timeout.

  - name: Fail
    description: |
      Triggered when the node cannot start the application or the hidden panel endpoint does not become reachable.
    causes:
      - name: Invalid Input
        description: |
          Missing or empty application path input.

      - name: Start Error
        description: |
          The operating system could not start the application with the provided path.

      - name: Timeout
        description: |
          The hidden panel /ping endpoint did not become reachable before the timeout elapsed and "Timeout leads to success" is disabled.
---
::
