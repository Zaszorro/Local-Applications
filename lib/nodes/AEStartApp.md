::wavedoc
---
title: Job AE Start App
description: |
  Starts Adobe After Effects on the local machine and waits until the hidden After Effects panel extension is reachable on http://127.0.0.1:4712/ping.

inputs:
  - name: After Effects application path
    description: |
      Absolute path to the Adobe After Effects application (.app on macOS or .exe on Windows).
    type: STRING
    mandatory: true
    example:
      - name: macOS
        value: /Applications/Adobe After Effects 2024/Adobe After Effects 2024.app
      - name: Windows
        value: C:\Program Files\Adobe\Adobe After Effects 2024\Support Files\AfterFX.exe

  - name: Enable timeout
    description: |
      Enables or disables timeout while waiting for the hidden After Effects panel extension.
    type: BOOLEAN
    mandatory: false
    default: true
    example:
      - name: Default
        value: true

  - name: Timeout (seconds)
    description: |
      Timeout in seconds used while waiting for the hidden After Effects panel extension when timeout is enabled.
    type: NUMBER
    mandatory: false
    default: 60
    example:
      - name: Default
        value: 60

  - name: Timeout leads to success
    description: |
      Controls whether reaching the timeout is treated as Success or Fail.
    type: BOOLEAN
    mandatory: false
    default: false
    example:
      - name: Typical
        value: false

outputs:
  - name: Message
    description: |
      Human-readable status message describing the outcome of the After Effects start attempt.
    type: STRING
    example:
      - name: Success
        value: After Effects started and hidden panel extension is reachable.
      - name: Already running
        value: After Effects is already running and hidden panel extension is reachable.
      - name: Failure
        value: After Effects could not be started.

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
