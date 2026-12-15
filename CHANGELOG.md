# Changelog

All notable changes to this website are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-15

### Added

- When the file and the proof are given the other way round, the page swaps
  them and says so.

### Changed

- Each box says plainly what goes in it; the proof box lists the endings a
  proof file has (.ots, .tsr, .tst).
- Messages are coloured by meaning: blue to inform or wait, green verified,
  amber not trusted or missing a file, red failed or an error.
- A proof still waiting for Bitcoin says so in plain words, instead of
  pointing to a command.

## [0.1.0] - 2026-12-15

### Added

- One page that checks an RFC 3161 time-stamp or an OpenTimestamps proof
  against a file in the browser, with anystamp 0.1.1 from npm. The report
  lists every check; it can be copied as text or downloaded as JSON.
- Options to trust another root certificate and to turn off the Bitcoin
  sources.
- What a proof shows, what the page trusts (roots, EU snapshot, Bitcoin
  sources, the anystamp version and integrity it runs), and the command line.
- Publishing to GitHub Pages on every push to `main`, after the tests.

[Unreleased]: https://github.com/sellatapp/anystamp.org/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/sellatapp/anystamp.org/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/sellatapp/anystamp.org/releases/tag/v0.1.0
