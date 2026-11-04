# Source Directory Guide

This directory contains application code organized by responsibility. Keep
screens focused on presentation and user interaction, and place shared or
infrastructure concerns in their corresponding directories.

| Directory | Responsibility |
| --- | --- |
| `components/` | Reusable interface components shared by screens. |
| `screens/` | Screen-level views and their presentation logic. |
| `navigation/` | Navigation setup and route definitions, when navigation is introduced. |
| `database/` | Database setup, schema, and persistence-specific code. |
| `services/` | Application operations and integrations that coordinate data or external systems. |
| `context/` | React context providers for state shared across parts of the app. |
| `hooks/` | Reusable custom React hooks. |
| `constants/` | Shared, non-changing application values and configuration. |
| `utils/` | Small, reusable functions that are independent of screens and infrastructure. |

Static images belong in `assets/images/`, and font files belong in
`assets/fonts/`. Add implementation files as the application is developed;
this structure does not introduce navigation, database behavior, or other
application features.
