# Release QA

- Build with `npm run package`; confirm the ZIP opens with `index.html` at its root and no missing local assets.
- Embed `dist/index.html` in a same-origin and cross-origin iframe; confirm canvas sizing, keyboard focus, and audio resume after a user gesture.
- Block the CrazyGames SDK URL and test on `file://`; the title screen, gameplay, pause, restart, and local best score must still work.
- Mute and unmute during play, pause/resume, then reload; the preference should persist and an ad timeout/error should always return control to the game.
- Open the Garage from the title, during play, and while paused; confirm it is the only visible modal, mid-run opening pauses the fuse, closing resumes only when appropriate, and `R` restarts immediately even with the Garage open.
- Earn cash, buy each upgrade, toggle Overclock, and set route medals; reload and confirm all career data persists and the HUD balance matches the Garage.
- Confirm each rail has clear standard/boost/hazard surface marks, aim prediction shows bounce points before launch, and the parcel fuse ring progresses at both the courier and active dock.
- Test pointer drag/release on desktop; test touch drag/release in portrait and landscape, including a swipe near the canvas edge. Confirm the page does not scroll or refresh.
- Play through all eight routes. Check bank prediction against actual wall contacts, boost rails, shallow hazard impacts, fuse warning, detonation, and final score persistence.