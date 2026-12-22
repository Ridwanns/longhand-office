' Starts a command with no visible window, waits for it and passes on its exit code.
' The scheduled refresh uses it because a console window owned by the task can be closed mid-run.
Dim i, line
For i = 0 To WScript.Arguments.Count - 1
  line = line & """" & WScript.Arguments(i) & """ "
Next
WScript.Quit CreateObject("WScript.Shell").Run(line, 0, True)
