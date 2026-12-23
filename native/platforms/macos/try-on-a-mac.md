# What only a real Mac can show

The files: the artifact `try-on-a-mac` of the branch's newest run of the workflow `native` (GitHub, logged in; three days).
Half an hour, on a Mac with Apple's processor (M1 or later) and macOS 12 or later. Note the model, the macOS version and the screen.

1. **In.** Open the `.dmg`, drag the app to Applications, open it. macOS stops it: System Settings > Privacy & Security >
   Open Anyway. Was that all, and did it say what we say it does?
2. **The look.** Is the text sharp? Drag the window's corner, use the green button, move it to another screen: does it stay sharp, and
   does anything stretch or flicker?
3. **A game.** Log in and walk about with the map on. Does the text come at once?
4. **Keys.** Cmd+C, Cmd+V, Cmd+A, Cmd+F. Left Option with a macro (Alt+...). Right Option for @ | { }. Function keys. An accent (´ then e).
5. **Out.** Cmd+Q in a game: does it ask? Quit in the Dock the same. Then log out of macOS with the app open: does it let go, and is all saved?
6. **The system.** Import a map (is the file dialog there, and does the game go on behind it?), add an own picture, press a link.
7. **The account**, one that may be written to: log in, close, open. Still logged in, and no question from the keychain?
8. **Sleep.** Close the lid for a minute in a game: does the app see that the link is gone?
9. **The pace**, for the session. In Terminal, in the folder `angle` that came along; send what it prints:
   `chmod +x angle-trial; xattr -dr com.apple.quarantine .; ANGLE_DIR=. ./angle-trial | tee pace.txt` (a minute; leave its window in front).
