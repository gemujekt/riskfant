# Governance

## Who decides

riskfant is maintained by gemujekt UG (haftungsbeschränkt); its managing director is the maintainer. The maintainer reviews issues and pull requests, decides on the direction of the project and on the content of the threat catalogue, and publishes the releases.

Decisions are made in the open where possible: in issues and pull requests of this repository. A change of direction that affects users, such as a new license, a change of the file format or the end of a release line, is announced in the changelog and in an issue before it takes effect.

## How releases are made

Releases are cut from `main` of this repository with a signed tag. The release package is assembled from that tag, and the release workflow builds the package again from it, compares the files and records a build provenance attestation for those that match (see [CONTRIBUTING.md](CONTRIBUTING.md#how-this-repository-is-maintained)). Every release package carries checksums, an SBOM and a VEX.

## If the maintainer is unavailable

The project currently has one maintainer. To limit that risk:

- The application, the MCP server and the release package can be built from this repository under the Apache License 2.0 with the same bytes; only the HTML and PDF editions of the user manual are produced separately from the Markdown sources in `manual/`. The catalogue content is licensed under CC BY 4.0. Anyone can continue the work in a fork without permission.
- Every release is a single HTML file that keeps working offline, independent of this repository or any service.
- If no release, security fix or answer to a security report has been published for 6 months, the project is to be considered unmaintained. Users should then rely on a maintained fork; the trademark rules in [TRADEMARKS.md](../TRADEMARKS.md) still require a different name for a fork.

We would like to add more maintainers over time. If you contribute regularly and are interested, please get in touch.

## Contact

Patrick.Thoma@gemujekt.de. Vulnerabilities only through the private channels in [SECURITY.md](SECURITY.md).
