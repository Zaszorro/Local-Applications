::wavedoc
---
title: Job AME Start App
description: |
  Starts Adobe Media Encoder on the local machine and waits until the hidden AME panel extension is reachable on http://127.0.0.1:4714/ping.

inputs:
  - name: AME application path
    description: |
      Absolute path to the Adobe Media Encoder application (.app on macOS or .exe on Windows). This value is passed to the operating system when launching AME.
    type: STRING
    mandatory: true
    example:
      - name: macOS
        value: /Applications/Adobe Media Encoder 2024/Adobe Media Encoder 2024.app
      - name: Windows
        value: C:\Program Files\Adobe\Adobe Media Encoder 2024\Adobe Media Encoder.exe

  - name: Enable timeout
    description: |
      Enables or disables timeout while waiting for the hidden AME panel extension. When disabled the node waits indefinitely until /ping is reachable.
    type: BOOLEAN
    mandatory: false
    default: true
    example:
      - name: Default
        value: true

  - name: Timeout (seconds)
    description: |
      Timeout in seconds that is used while waiting for the hidden AME panel extension when timeout is enabled.
    type: NUMBER
    mandatory: false
    default: 60
    example:
      - name: Default
        value: 60

  - name: Timeout leads to success
    description: |
      If true the node still finishes on Success when the timeout is reached, otherwise it triggers the Fail connector.
    type: BOOLEAN
    mandatory: false
    default: false
    example:
      - name: Typical
        value: false

outputs:
  - name: Message
    description: |
      Human-readable status message describing the outcome of the AME start attempt.
    type: STRING
    example:
      - name: Success
        value: AME started and hidden panel extension is reachable.
      - name: Already running
        value: AME is already running and hidden panel extension is reachable.
      - name: Failure
        value: AME could not be started.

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
