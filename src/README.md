# Source Directory Guide

The directories below define intended responsibilities for application code. A directory may not exist until code is needed, and its description does not mean that a related feature has been implemented.

| Directory | Responsibility |
| --- | --- |
| `navigation/` | React Navigation setup and route definitions. |
| `screens/` | Screen-level presentation and interaction. |
| `components/` | Reusable UI shared by screens. |
| `database/` | Persistence-specific code. The agreed target is JSON records in AsyncStorage, not a relational SQL database. |
| `services/` | Application operations and integrations, including business rules and ownership enforcement. |
| `context/` | Providers for state shared across the application. |
| `hooks/` | Reusable hooks. |
| `constants/` | Shared fixed values. |
| `utils/` | Helpers independent of application infrastructure. |

Static images belong in `assets/images/`; fonts belong in `assets/fonts/`. Keep presentation separate from persistence and business logic. The current source includes prototype Welcome, Login, and Register screens and shared UI components; authentication, persistence, and task features are not implemented.
