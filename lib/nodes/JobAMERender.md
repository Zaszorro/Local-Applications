::wavedoc
---
title: Job AME Render
description: |
  Sends the currently processed job to the local Adobe Media Encoder (AME) panel extension, monitors the render progress and reports the destination file once AME finishes. The node automatically starts AME when necessary and can optionally terminate the application afterwards.

inputs:
  - name: AME application path
    description: |
      Absolute path to the Adobe Media Encoder application (.app bundle on macOS or .exe on Windows). Used both to start AME and, if enabled, to terminate it after the render.
    type: STRING
    mandatory: true
    example:
      - name: macOS
        value: /Applications/Adobe Media Encoder 2024/Adobe Media Encoder 2024.app
      - name: Windows
        value: C:\Program Files\Adobe\Adobe Media Encoder 2024\Adobe Media Encoder.exe

  - name: Source file
    description: |
      Full path to the project or media file that should be rendered. Can contain multiple paths separated by a semicolon for stitch workflows.
    type: STRING
    mandatory: true
    example:
      - name: Typical
        value: {job.source}

  - name: Destination file
    description: |
      Full path (without file extension) to the output location. The parent folder must exist and be writable. AME appends the final extension based on the applied preset.
    type: STRING
    mandatory: true
    example:
      - name: Example
        value: /Volumes/Delivery/V001/master

  - name: EPR path
    description: |
      Path to the Adobe Media Encoder preset (.epr) that defines the encoder and wrapper.
    type: STRING
    mandatory: true
    example:
      - name: Example
        value: /Volumes/Config/Templates/EPR/myhighresepr.epr

  - name: Render message
    description: |
      Dashboard message that is shown while AME is processing the job.
    type: STRING
    mandatory: false
    default: Rendering with AME as user '{user.name}'

  - name: Render done message
    description: |
      Dashboard message that is shown once AME finishes successfully.
    type: STRING
    mandatory: false
    default: Rendering with AME as user '{user.name}' has been successful.

  - name: Render IN to OUT
    description: |
      When enabled the node forwards the job's IN and OUT markers to AME to render only the selected time range.
    type: BOOLEAN
    mandatory: false
    default: false

  - name: Kill AME when done
    description: |
      If true the node issues a shutdown command for Adobe Media Encoder after the render completed.
    type: BOOLEAN
    mandatory: false
    default: false

outputs:
  - name: Message
    description: |
      Human-readable status or error description of the AME render attempt.
    type: STRING
    example:
      - name: Success
        value: Rendering with AME as user 'john.doe' has been successful.
      - name: Failure
        value: Could not reach AME panel on http://127.0.0.1:4714/ping within 128 seconds.

  - name: Destination file
    description: |
      Final destination path as reported by AME after a successful render.
    type: STRING
    example:
      - name: Success
        value: /Volumes/Delivery/V001/master.mov

connectors:
  - name: Success
    description: |
      Triggered when AME accepted the job, processed it and reported status FINISHED.

  - name: Fail
    description: |
      Triggered when the node cannot validate paths, cannot communicate with AME or AME reports an error/timeout.
    causes:
      - name: Invalid Input
        description: |
          Mandatory path inputs are missing or point to non-existing files/folders.
      - name: Panel Timeout
        description: |
          AME panel at http://127.0.0.1:4714 never became reachable or progress stalled for roughly 35 minutes.
      - name: AME Error
        description: |
          The AME panel returned status FAILED or STOPPED along with an error message.
::
