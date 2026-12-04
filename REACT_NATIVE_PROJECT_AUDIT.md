# React Native Task Manager Project Audit

> **Status and scope:** This document is an analysis of the original academic design and is not the active implementation specification.
>
> The current working implementation direction is documented in:
> - [README.md](README.md)
> - [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
> - [docs/DECISIONS.md](docs/DECISIONS.md)
>
> **Original academic design (historical reference):** The supplied formal design report specifies SQLite and grants administrators broader permissions, including account/category management and access to application-wide task views. This audit preserves those original findings. Its Native Android recommendations describe the academic design's Android approach and are not the current application platform direction.
>
> **Current working project decisions:** The project is Expo-managed React Native with React Navigation and local-first JSON records in AsyncStorage. Regular users own their personal data; administrators are monitor-only, limited to registered-user monitoring and aggregate statistics. Other current decisions—including task lifecycle, categories, projects, reminders, and security boundaries—are recorded in `docs/DECISIONS.md`. These are working decisions, not implemented features.
>
> **Pending instructor validation:** Confirm whether AsyncStorage satisfies the course database requirement, whether monitor-only administrator permissions are accepted, and whether any other deviation from the formal design requires approval. No instructor approval is claimed here.

**Inspection scope:** existing repository source and configuration, plus the supplied
`docs/Task_Manager_Formal_Design_Report.pdf`. This report documents the project as
found; it does not implement or recommend silently substituting behavior.

## Executive summary

The repository is an Expo-managed React Native application written in JavaScript.
Its implemented app is an early authentication/onboarding UI prototype: the initial
screen is a welcome page, with routes to login and registration. The forms perform
client-side validation and display alerts where authentication or registration would
eventually happen. There is no successful login or registration path, no authenticated
state, no user roles, no task screens, and no database or notification integration.

The root `README.md` and the supplied design report describe a substantially broader
product. In particular, the PDF is a **shared design specification**, not proof of
features in the React Native source. It describes a target local SQLite model with
`USER`, `CATEGORY`, `TASK`, and `REMINDER` tables, role-specific use cases, and
reminders. None of those entities or operations is implemented in this repository.
The schema and workflows below therefore distinguish:

- **Current implementation:** evidenced by checked-in JavaScript and configuration.
- **Design target:** specified in the supplied PDF, but not implemented here.

The design report is the only supplied course/design material identified in the
repository. No separate Android course handout or Android source project was present
in the inspected root.

## 1. Project overview

| Item | Finding |
|---|---|
| Application name | Expo project `TaskManagerRN`; UI branding says “Taskly”. |
| Purpose in source | Onboarding and authentication form prototype. |
| Package | `taskmanagerrn`, version `1.0.0`. |
| Platform workflow | Expo-managed project, launched through Expo CLI. |
| Language | JavaScript with JSX; no TypeScript source/configuration found. |
| Current initial screen | `Welcome`. |
| Current application data | Only screen-local React state while each screen is mounted. |
| Backend/database | None implemented. |
| Native project folders | No checked-in `android/` or `ios/` directories at the root. |
| Design-reference status | PDF labels itself an approved shared design baseline dated 4 November 2026; it is not an implementation inventory. |

### Launch and configuration

- `package.json` sets `index.js` as the entry point. `index.js` calls Expo's
  `registerRootComponent(App)`.
- `App.js` wraps the stack in `SafeAreaProvider`, `StatusBar`, and
  `NavigationContainer`, and defines the three routes.
- Scripts are `npm start` (`expo start`), `npm run android` (`expo start --android`),
  `npm run ios` (`expo start --ios`), and `npm run web` (`expo start --web`).
  `README.md` instructs installing with `npm install` and starting with
  `npx expo start`.
- `app.json` sets a portrait, light-interface app, icon/adaptive-icon assets, iOS
  tablet support, a web favicon, and the `expo-status-bar` plugin.
- `.gitignore` excludes `node_modules`, Expo output/cache, web output, local
  environment files matching `.env*.local`, and generated `android/` and `ios/`
  folders. No environment file, secrets configuration, EAS configuration, Babel
  configuration, or native project configuration was found at the repository root.
- The package manifest and lockfile agree on the direct dependency versions below.
  `npm ls --depth=0` completed successfully during inspection.

### Technology stack and directly installed dependencies

Versions below are those declared and observed in the installed direct dependency
tree; the lockfile uses lockfile version 3.

| Technology | Version | Role |
|---|---:|---|
| Expo | `58.0.23` installed (`^58.0.23` declared) | Managed runtime and CLI. |
| React Native | `0.88.1` | Cross-platform UI runtime. |
| React | `19.3.0` | Component/state runtime. |
| `@react-navigation/native` | `7.5.1` | Navigation container. |
| `@react-navigation/native-stack` | `7.21.0` | Native stack navigator. |
| `react-native-safe-area-context` | `5.11.1` | Safe-area handling. |
| `react-native-screens` | `4.30.1` | Native screen integration used by navigation. |
| `expo-status-bar` | `58.0.4` | Status-bar styling. |

There is **no** installed/declared SQLite package (`expo-sqlite` or other SQLite
driver), notifications package, secure-storage package, AsyncStorage, authentication
provider, form-validation library, or state-management library. The application does
not make network requests in the inspected source.

## 2. Repository structure

This tree lists project files and source directories, not the expanded contents of
`node_modules/` or `.git/`. `.expo/` was present locally and is ignored by Git.

```text
TaskManagerRN/
├── .gitignore
├── AGENTS.md
├── App.js
├── LICENSE
├── README.md
├── app.json
├── index.js
├── package.json
├── package-lock.json
├── assets/
│   ├── android-icon-background.png
│   ├── android-icon-foreground.png
│   ├── android-icon-monochrome.png
│   ├── favicon.png
│   ├── icon.png
│   ├── splash-icon.png
│   ├── fonts/
│   │   └── .gitkeep
│   └── images/
│       └── .gitkeep
├── docs/
│   └── Task_Manager_Formal_Design_Report.pdf
└── src/
    ├── README.md
    ├── components/
    │   ├── .gitkeep
    │   ├── AuthHeader.js
    │   ├── BrandLogo.js
    │   ├── FormInput.js
    │   ├── PasswordInput.js
    │   ├── PrimaryButton.js
    │   └── WelcomeIllustration.js
    ├── constants/
    │   └── .gitkeep
    ├── context/
    │   └── .gitkeep
    ├── database/
    │   └── .gitkeep
    ├── hooks/
    │   └── .gitkeep
    ├── navigation/
    │   └── .gitkeep
    ├── screens/
    │   ├── .gitkeep
    │   ├── LoginScreen.js
    │   ├── RegisterScreen.js
    │   └── WelcomeScreen.js
    ├── services/
    │   └── .gitkeep
    └── utils/
        └── .gitkeep
```

### Responsibilities of important files/directories

| Location | Actual responsibility/content |
|---|---|
| `App.js` | Root providers, status bar, navigation container, and inline native-stack route declarations. |
| `index.js` | Expo registration of the root React component. |
| `app.json` | Expo app identity, orientation, icons, UI mode, web favicon, and status-bar plugin. |
| `src/screens/` | The three implemented route screens: welcome, login, and registration. |
| `src/components/` | Shared form controls, branding, and CSS-like drawn illustrations. |
| `src/database/`, `src/navigation/`, `src/services/`, `src/context/`, `src/hooks/`, `src/constants/`, `src/utils/` | Empty placeholders containing `.gitkeep`; no implementation files. |
| `assets/` | App icons and favicon. `fonts/` and `images/` contain only `.gitkeep`; the screen illustrations are composed from `View` and `Text`, not loaded image assets. |
| `README.md` | Project overview, proposed feature list, declared technologies, and setup/launch notes; several listed capabilities are aspirational and absent from source. |
| `src/README.md` | Intended directory-responsibility guide; it explicitly says the directory structure itself does not add behavior. |
| `docs/Task_Manager_Formal_Design_Report.pdf` | Shared product/design baseline used as a target reference in this audit, not app code. |
| `AGENTS.md` | Repository-local development guidance; not runtime behavior. |

## 3. Application architecture

The current architecture is a small component tree, not a layered task-management
application:

1. `index.js` registers `App`.
2. `App.js` mounts safe-area and status-bar providers and owns the React Navigation
   stack.
3. Each route owns its own local input state and validation handlers.
4. Shared presentational components render the form fields, password visibility
   control, buttons, brand mark, and illustrations.
5. There are no services, models, hooks, database modules, auth context, global
   store, API client, or data repositories.

`src/README.md` describes directories intended for later responsibilities, but their
presence does not mean those responsibilities exist. Styles are colocated in each
screen/component via `StyleSheet.create`; there is no separate design-token system.

## 4. Complete screen inventory and navigation

Only the following three routes are registered in `App.js`.

### 4.1 Welcome

| Item | Observed behavior |
|---|---|
| Screen/file | `WelcomeScreen`, `src/screens/WelcomeScreen.js`. |
| Purpose | Landing/onboarding screen with “Achieve Your Goals. Effortlessly.” messaging and Taskly branding. |
| UI | Safe-area wrapper, scroll view, `WelcomeIllustration`, `BrandLogo`, heading/description, `PrimaryButton`, and login prompt. |
| Actions/events | `handleGetStarted` navigates to `Register`; `handleLogIn` navigates to `Login`. |
| Data displayed/received/modified | Static copy and illustration; no route parameters or business data. Screen-local `height` comes from `useWindowDimensions()` and determines illustration height (clamped to 180–250 dp). No persisted data is changed. |
| Destinations | Register and Login. |

### 4.2 Login

| Item | Observed behavior |
|---|---|
| Screen/file | `LoginScreen`, `src/screens/LoginScreen.js`. |
| Purpose | Collect an email-or-username identifier and password; currently a UI/validation stub. |
| UI | `AuthHeader` with login illustration, identifier `FormInput`, `PasswordInput`, “Forgot Password?” action, `PrimaryButton` “Sign In”, and link to registration. |
| State/data | Local `identifier`, `password`, and `errors` states; no props other than React Navigation's `navigation`. |
| Actions/events | `handleIdentifierChange` and `handlePasswordChange` update local state and clear the corresponding error. Identifier keyboard submit focuses password via `passwordInputRef`. `handleSignIn` validates, then shows an “Authentication will be connected to SQLite later” alert instead of authenticating. `handleForgotPassword` shows an unavailable alert. Link navigates to Register. |
| Validation | Trimmed identifier must be non-empty. If it contains `@`, it must match `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`; otherwise any non-empty string is accepted as a username. Password is required and must have at least 8 JavaScript string characters. |
| Data modified | Only the component's temporary input/error state. There is no user lookup, session change, network request, or database operation. |
| Destinations | Register. Successful login has no destination because successful authentication is not implemented. |

### 4.3 Registration

| Item | Observed behavior |
|---|---|
| Screen/file | `RegisterScreen`, `src/screens/RegisterScreen.js`. |
| Purpose | Collect full name, email, password, and terms acceptance; currently a validation/UI stub. |
| UI | `AuthHeader` with registration illustration; three form controls; custom terms checkbox; “Create Account” button; Google and Apple buttons; login link. |
| State/data | Local `fullName`, `email`, `password`, `acceptedTerms`, and `errors`; refs move focus between inputs. No route parameters. |
| Actions/events | `updateField` creates field handlers and clears the changed field's error. `handleTermsToggle` flips the checkbox and clears its error. `handleCreateAccount` validates and then displays “Registration will be connected to SQLite later”; it does not create an account. `handleSocialPress(provider)` displays an unavailable alert. Login link navigates to Login. |
| Validation | Full name must be non-empty after trimming; email must be non-empty and match the same email regex after trimming; password must be non-empty and at least 8 characters; terms must be accepted. There is no name length/content validation, password confirmation/complexity check, duplicate-email check, or role input. |
| Data modified | Only local form/error state. No user record is created and inputs do not survive app/screen teardown. |
| Destinations | Login. Successful registration has no destination because account creation is not implemented. |

### Shared components

| Component/file | Purpose and behavior |
|---|---|
| `src/components/FormInput.js` | Reusable labeled `TextInput`, optional error text, focus ref forwarding, submit callback, keyboard options, and optional trailing accessory. |
| `src/components/PasswordInput.js` | Wraps `FormInput`; toggles `secureTextEntry` using local `visible` state and a Show/Hide action. |
| `src/components/PrimaryButton.js` | Styled accessible `Pressable` button with pressed visual feedback. |
| `src/components/AuthHeader.js` | Brand logo, a CSS-like login or registration illustration chosen by `variant`, title, and subtitle. |
| `src/components/BrandLogo.js` | Text-based “Taskly” brand mark and accessible label. |
| `src/components/WelcomeIllustration.js` | Decorative task/person/checkmark illustration assembled from React Native views and text. |

### Navigation flow (implemented)

```mermaid
flowchart TD
    W[Welcome - initial route] -->|Get Started| R[Register]
    W -->|Log In| L[Login]
    L -->|Sign Up| R
    R -->|Log In| L
    L -->|Valid form| LA[Unavailable authentication alert]
    R -->|Valid form and terms accepted| RA[Unavailable registration alert]
    L -->|Forgot Password| FP[Unavailable recovery alert]
    R -->|Google or Apple| SA[Unavailable social sign-in alert]
```

The stack is declared with `headerShown: false`. Navigation calls use `navigate`,
so route-stack history is retained; there is no auth guard, role-dependent branch,
logout route, deep-link setup, or post-authentication route. The initial route is
always `Welcome`, regardless of any prior app use.

## 5. User roles and authentication

### Current implementation

- Registration UI has no role selector or role assignment.
- Login accepts an identifier and password but does not check credentials.
- Both valid form handlers stop at an explicit alert explaining that SQLite/auth
  connection is pending.
- Passwords are held temporarily in React state while the form is mounted. They are
  neither hashed, persisted, nor transmitted in the inspected code.
- There is no user/session persistence, authentication context, logout, authorization
  check, administrator provisioning, role-aware navigation, or password reset.
- The login form's support for a “username” is a validation/UI affordance only. The
  registration form collects no username, and there is no credential store that
  could resolve either identifier.
- Google and Apple buttons are placeholders that show alerts.
- Terms of Service are not linked to or rendered as a document; only checkbox
  acceptance is implemented.

**Conclusion:** neither the Administrator role nor the Regular/Normal User role
exists in executable app behavior. No user permissions can be established from the
React Native application as it currently stands.

### Design target (PDF, not implemented)

The shared design specification defines Visitor (pre-authentication), Normal User
(`USER`), and Administrator (`ADMIN`). Public registration is supposed to create
`USER` accounts only; the first administrator is provisioned through a trusted
setup process. A Normal User manages only their own tasks and sees personal
statistics. An Administrator manages user accounts and shared categories and can
view application-wide tasks. Role-based navigation follows successful login.

### Security and privacy limitations

There is currently no implemented credential processing or data storage to audit
for hash algorithms or authorization enforcement. Do not treat the form validation
as authentication. If the PDF's future offline-only design is followed, its own
security section notes that local role checks and a local database do not provide
server-grade resistance against a user with sufficient device/app access. Password
hashing, administrator provisioning, account privacy, and task ownership checks
remain requirements for the future implementation, not present protections.

## 6. Task-management business logic and workflows

No task-related screen, event handler, service, model, database call, category list,
filter, sort, search, deadline, reminder, or notification operation was found in the
application source. Consequently, there is no current create/read/update/delete
execution flow to document.

| Operation/feature | Current source behavior | Design target only |
|---|---|---|
| Create/read/update/delete tasks | No task UI or code. | Normal User CRUD for own tasks; validate title/category/ownership; PDF UC05. |
| Assign category | No categories or selection UI. | One category per task from shared list; PDF UC06. |
| Task priority | No field or control in app source or PDF's specified task schema. | Not specified. |
| Deadline | No date/time UI or stored value. | Optional deadline, `NULL` when absent; PDF UC07. |
| Status/completion | No task status or completion control. | `PENDING`/`COMPLETED`; completion cancels reminders; PDF UC09. |
| Reminders/notifications | No scheduling, permission request, or notification library. | Zero or more reminders and local notifications; PDF UC08 and BR12. |
| Filtering/sorting/search | No task list or corresponding controls. | Admin task overview may filter; no concrete filter/sort/search rules specified. |
| Dashboard/statistics | No dashboard or task counts. | Personal total/pending/completed/overdue counts; PDF UC10. |
| Admin operations | No administration UI or operations. | Manage users/categories and view all tasks; PDF UC03, UC04, UC11. |

Thus, for each requested execution pattern (interaction → handler → business logic →
database → UI refresh), the current task-manager flow is **absent**. The registration
and login stubs above are the only form submission flows.

## 7. Database analysis

### A. Actual database inventory

**No database is implemented.** The `src/database/` directory contains only
`.gitkeep`. The manifest/lockfile contain no SQLite dependency; there is no
initialization/connection code, DDL, model, DAO, query, CRUD function, seed data,
foreign-key configuration, migration, or persistence mechanism. Therefore the
actual implemented table inventory is empty:

| Actual table | Columns/keys/constraints |
|---|---|
| None | No source-defined tables, columns, primary keys, foreign keys, or database constraints exist. |

The earlier README listed SQLite among the planned technologies and described
persistence, categories, reminders, and task CRUD as project capabilities. The
current README identifies AsyncStorage as the planned persistence approach and
distinguishes intended scope from implemented features; none of these target
capabilities is verified in the current source.

### B. Design-target database schema (PDF only)

The following is transcribed from the shared design specification to inform a future
equivalent implementation. It is **not a schema currently present in this app**.
The PDF describes local SQLite storage, foreign-key enforcement, and these four
tables:

| Table | Column | SQLite type | Nullability/constraints in PDF |
|---|---|---|---|
| `USER` | `id` | `INTEGER` | Primary key, not null. |
| `USER` | `name` | `TEXT` | Not null. |
| `USER` | `email` | `TEXT` | Not null, unique. |
| `USER` | `password_hash` | `TEXT` | Not null. |
| `USER` | `role` | `TEXT` | Not null; `ADMIN` or `USER`. |
| `CATEGORY` | `id` | `INTEGER` | Primary key, not null. |
| `CATEGORY` | `name` | `TEXT` | Not null, unique. |
| `TASK` | `id` | `INTEGER` | Primary key, not null. |
| `TASK` | `title` | `TEXT` | Not null. |
| `TASK` | `description` | `TEXT` | Nullable. |
| `TASK` | `deadline` | `TEXT` | Nullable; ISO-8601 date/time. |
| `TASK` | `status` | `TEXT` | Not null; `PENDING` or `COMPLETED`. |
| `TASK` | `user_id` | `INTEGER` | Not null; FK to `USER.id`. |
| `TASK` | `category_id` | `INTEGER` | Not null; FK to `CATEGORY.id`. |
| `REMINDER` | `id` | `INTEGER` | Primary key, not null. |
| `REMINDER` | `reminder_date` | `TEXT` | Not null; ISO-8601 date/time. |
| `REMINDER` | `is_triggered` | `INTEGER` | Not null; 0 or 1. |
| `REMINDER` | `task_id` | `INTEGER` | Not null; FK to `TASK.id`. |

The PDF does not specify integer auto-increment behavior, indexes beyond the stated
uniqueness constraints, timestamp/audit fields, or case-sensitivity rules. They
should not be inferred from this report.

```mermaid
erDiagram
    USER ||--o{ TASK : owns
    CATEGORY ||--o{ TASK : classifies
    TASK ||--o{ REMINDER : has

    USER {
        INTEGER id PK
        TEXT name
        TEXT email UK
        TEXT password_hash
        TEXT role
    }
    CATEGORY {
        INTEGER id PK
        TEXT name UK
    }
    TASK {
        INTEGER id PK
        TEXT title
        TEXT description "nullable"
        TEXT deadline "nullable ISO-8601"
        TEXT status
        INTEGER user_id FK
        INTEGER category_id FK
    }
    REMINDER {
        INTEGER id PK
        TEXT reminder_date
        INTEGER is_triggered
        INTEGER task_id FK
    }
```

**Target relationships and deletion rules:** one User owns zero-or-more Tasks, and
each Task has exactly one owner; one Category classifies zero-or-more Tasks, and
each Task has exactly one category; one Task has zero-or-more Reminders, and each
Reminder belongs to one Task. The PDF requires task deletion to cascade to reminders.
Deleting a category referenced by tasks is restricted until tasks are reassigned.
Deleting a user with tasks is restricted until they are explicitly reassigned or
deleted. SQLite foreign-key enforcement must be enabled.

`overdue` is not a persisted field/status in the PDF model. It is derived as
`deadline < current time AND status = PENDING`. There is no priority column in that
model.

### C. Database operation mapping

| Operation | Current file/function | Current implementation |
|---|---|---|
| Initialize/open database | None | Not implemented. |
| Create/seed tables/categories | None | Not implemented. PDF target says seed 24 predefined categories once, but this repository has no seed code or category names. |
| Create/read/update/delete users | None | Not implemented. Registration form does not insert a user. |
| Authenticate/query user | None | Not implemented. Login does not query credentials. |
| Create/read/update/delete categories | None | Not implemented. |
| Create/read/update/delete tasks | None | Not implemented. |
| Create/read/update/delete reminders | None | Not implemented. |
| Persist/refresh UI data | None | Not implemented; input state is local React state only. |

## 8. Business workflows

### Implemented registration and login UI flows

These are validation-and-placeholder flows, not successful account workflows:

```mermaid
flowchart TD
    A[Visitor opens Register] --> B[Enter name, email, password]
    B --> C[Toggle terms acceptance]
    C --> D{Required fields, email, password length, terms valid?}
    D -->|No| E[Set inline field errors]
    D -->|Yes| F[Show Registration unavailable alert]
    F --> G[No account created; remain in form]

    H[Visitor opens Login] --> I[Enter email/username and password]
    I --> J{Identifier and password valid?}
    J -->|No| K[Set inline field errors]
    J -->|Yes| L[Show Sign in unavailable alert]
    L --> M[No credential lookup or authenticated session]
```

### Intended workflows documented by the design PDF (not implemented)

- **Registration:** public visitor submits name/email/password → validate required
  values and unique email → hash password → insert `USER` role → confirm. The PDF
  prohibits public selection of `ADMIN`.
- **Login:** retrieve account by email → verify password against hash → identify role
  → route to the matching dashboard. Invalid credentials should not disclose whether
  an email exists.
- **Administrator:** authenticated `ADMIN` manages accounts and shared categories
  and views all application tasks. User/category deletion is constrained when tasks
  refer to the record.
- **Normal User:** authenticated `USER` sees only own tasks, creates/edits/deletes
  them, assigns one category, sets an optional deadline, sets reminders, completes
  tasks, and sees personal statistics.
- **Task completion/deletion:** update completion status or remove the task, cancel
  outstanding scheduled notifications, and (on deletion) cascade reminder records.
- **Offline operation:** core tasks should be persisted locally. This is a PDF
  acceptance requirement, not an observed app feature.

The PDF additionally excludes remote synchronization/multi-device conflict
resolution, cloud storage, social/team collaboration, and recurring tasks from its
initial scope.

## 9. Functional inventory

Statuses refer to actual current application behavior, not to the README/PDF's
aspirations.

| Capability | Status | Evidence / qualification |
|---|---|---|
| Welcome/onboarding UI | IMPLEMENTED | Welcome screen with branding, copy, illustration, and navigation links. |
| Navigate among welcome/login/register | IMPLEMENTED | Three registered stack routes and links between them. |
| Registration form UI | IMPLEMENTED | Name, email, password, terms checkbox, and submit action are rendered. |
| Registration validation | PARTIALLY IMPLEMENTED | Required checks, email regex, 8-character minimum, and terms gate exist; no persistence, uniqueness check, or confirmation path. |
| Account creation | NOT IMPLEMENTED | Valid submission shows an explicit unavailable alert. |
| Login form UI | IMPLEMENTED | Identifier/password inputs and submit action are rendered. |
| Login validation | PARTIALLY IMPLEMENTED | Required identifier/password, conditional email syntax, and 8-character minimum; no credential verification. |
| Authentication/session persistence | NOT IMPLEMENTED | No credential lookup, session, or persistent user state. |
| User roles and role-based navigation | NOT IMPLEMENTED | No role data, authorization, admin bootstrap, or role-specific route. |
| Logout | NOT IMPLEMENTED | No authenticated state or logout control. |
| Password visibility toggle | IMPLEMENTED | PasswordInput toggles secure text display. |
| Password recovery | NOT IMPLEMENTED | Action only shows an unavailable alert. |
| Google/Apple sign-in | NOT IMPLEMENTED | Actions only show unavailable alerts. |
| Terms content/link | NOT IMPLEMENTED | Checkbox exists; no terms screen/document/link. |
| Dashboard/task statistics | NOT IMPLEMENTED | No dashboard or task data. |
| Task create/read/update/delete | NOT IMPLEMENTED | No task screen/model/data layer. |
| Task ownership/assignment | NOT IMPLEMENTED | No user/task entities or assignment code. |
| Categories, category CRUD/selection | NOT IMPLEMENTED | No category UI/data; PDF's 24 initial categories have not been seeded. |
| Priorities | NOT IMPLEMENTED | No priority exists in app source or PDF schema. |
| Deadlines | NOT IMPLEMENTED | No date/time control or stored deadline. |
| Completion/status | NOT IMPLEMENTED | No task status or completion action. |
| Reminders and notification delivery | NOT IMPLEMENTED | No reminder state, scheduling, permission handling, or notification dependency. |
| Filtering/sorting | NOT IMPLEMENTED | No task list or controls; PDF only generally mentions admin filtering. |
| Search | NOT IMPLEMENTED | No search UI/logic specified in app source. |
| Database/local persistence/offline task use | NOT IMPLEMENTED | No database dependency or persistence code. |
| Administrator user/category management | NOT IMPLEMENTED | No admin screens or operations. |
| Administrator task overview | NOT IMPLEMENTED | No task overview. |
| UI accessibility basics | PARTIALLY IMPLEMENTED | Several buttons/illustrations/inputs have accessibility labels/roles, but this is not a complete accessibility audit. |

## 10. React Native to Native Android mapping

All Activity/layout/resource names below are **proposals**, not existing Android
files. The first three correspond to implemented React Native screens; subsequent
screens are proposed only because the PDF specifies those use cases.

### Component and platform mapping

| Existing React Native concept | Native Android equivalent to investigate |
|---|---|
| React components (`WelcomeScreen`, `LoginScreen`, `RegisterScreen`, shared components) | XML layouts and Android Views/widgets; reusable form/header views as appropriate. |
| `StyleSheet` values colocated in JavaScript | XML resources such as `res/values/colors.xml`, `dimens.xml`, and `styles.xml`; use drawable resources for shapes/states. |
| JavaScript event handlers (`onPress`, `onChangeText`, `handleSignIn`) | Java `OnClickListener`, `TextWatcher`, editor-action listeners, and validation methods. |
| React Navigation native stack | Android Activities and explicit Intents, with back-stack behavior intentionally matched. |
| React local state | Activity/view state for transient forms; application/session state for authenticated user/role. |
| SQLite/database layer | SQLiteOpenHelper or Room/SQLite, as allowed by the course; the PDF names Room/SQLite for Native Android. Match the shared logical schema and constraints. |
| Image/drawn assets | `res/drawable`/`mipmap`; vector or raster resources. Current illustrations are drawn with Views/Text and can be recreated with XML/drawables rather than exported image assets. |
| Text literals in JSX | `res/values/strings.xml` (including labels, validation errors, alerts, accessibility text). |
| Navigation parameters (none currently) | Intent extras for identifiers/selected item data; validate extras and load authoritative records from the database. |
| Safe area/status bar | Android window insets/system-bar configuration and theme; test keyboard and gesture/navigation-bar insets. |
| `Pressable`/`TextInput` | `Button`/`MaterialButton` or accessible clickable view; `TextInputLayout`/`EditText` as course/library constraints permit. |

### Proposed screen-by-screen mapping

| React Native screen or target screen | Proposed Android Activity | Proposed XML layout | Required resources | Navigation | Required database operations |
|---|---|---|---|---|---|
| Welcome (implemented) | `WelcomeActivity` | `activity_welcome.xml` | Brand/icon/drawn illustration, strings, colors, button styles. | Launcher; buttons open Login or Registration. | None. |
| Login (implemented UI only) | `LoginActivity` | `activity_login.xml` | Text fields, password visibility control, inline error strings, login illustration. | Open Registration/recovery placeholder; after real login route to User or Admin destination. | Target: lookup account by email, verify stored password hash, read role. |
| Registration (implemented UI only) | `RegistrationActivity` | `activity_registration.xml` | Name/email/password fields, terms checkbox, validation strings, social-button placeholders only if retained. | Open Login; on successful registration show success/login flow. | Target: validate unique email, hash password, insert `USER` account. |
| Normal-user dashboard/statistics (not present) | `UserDashboardActivity` | `activity_user_dashboard.xml` | Count cards/labels, empty state, task-list navigation. | To task list/create; should not expose admin screens. | Read authenticated user's tasks and calculate total/pending/completed/overdue. |
| Personal task list (not present) | `TaskListActivity` | `activity_task_list.xml` | RecyclerView row, empty/loading/error states, filter controls only if defined. | To task form/reminders; return refreshes list. | Read tasks filtered by current `user_id`, categories/status/deadlines as needed. |
| Create/edit task (not present) | `TaskFormActivity` | `activity_task_form.xml` | Title/description fields, category selector, deadline picker, validation strings. | Open from list; pass task ID for edit. | Read categories; insert/update task; enforce owner and category foreign key. |
| Reminder management (not present) | `ReminderManagementActivity` | `activity_reminder_management.xml` | Reminder list, date/time picker, permission/empty-state strings. | Open from a personal task; return refreshes reminder list. | Read/insert/update/delete task reminders; verify task ownership; schedule/cancel OS notifications. |
| Administrator home (not present) | `AdminDashboardActivity` | `activity_admin_dashboard.xml` | Admin navigation options and labels. | To user management, categories, and task overview. | Role check/current user; optionally counts if specified by product design. |
| Administrator user management (not present) | `AdminUserManagementActivity` | `activity_admin_user_management.xml` | User list rows, confirmation dialogs, empty/error states. | To user create/edit form; return refresh. | Read users; update/delete accounts under task ownership/last-admin policy. |
| Administrator user create/edit (not present) | `AdminUserFormActivity` | `activity_admin_user_form.xml` | Name/email/role controls only as authorized by admin workflow, errors. | From user management; pass user ID for edit. | Insert/update users; enforce unique email, password hashing, and role policy. |
| Administrator categories (not present) | `AdminCategoryManagementActivity` | `activity_admin_category_management.xml` | Category list, add/edit controls, deletion confirmation/errors. | From Admin dashboard; return refresh. | Read/create/update/delete categories; block deletion while tasks reference category. |
| Administrator task overview (not present) | `AdminTaskOverviewActivity` | `activity_admin_task_overview.xml` | Task rows with owner/category/status, empty state, only specified filters. | From Admin dashboard; read-only detail navigation if needed. | Read all tasks joined with user/category; restrict route to `ADMIN`. |

Only three screen/activity mappings can be traced to existing app screens. The other
entries are the minimum screen-level decomposition proposed to cover the PDF's
specified use cases; exact layout and interaction design should be confirmed against
the course rubric before coding.

## 11. Identified gaps, limitations, and potential defects

1. **Core product gap:** task management, categories, reminders, database persistence,
   offline use, dashboards, and administration are absent. README claims should not
   be used as evidence that they work.
2. **Auth is a dead end:** both forms can validate and then only show an alert. There
   is no success, failure-from-credentials, or return-to-login state.
3. **Identifier mismatch:** login accepts usernames, while registration collects no
   username; even a real auth implementation would need a defined lookup contract.
4. **No account uniqueness handling:** the registration form cannot detect duplicate
   emails; the PDF target requires uniqueness.
5. **No role model or admin provisioning:** neither role is represented in app code.
6. **No recovery/social implementation:** visible controls are unavailable stubs.
7. **No data lifecycle:** all form values are local to the mounted screen; there is
   no persistence, migration, backup, or offline behavior.
8. **No verification suite/configuration:** no test files, test script, lint script,
   or TypeScript config appears in the inspected project tree. No automated functional
   tests were run as part of this source-only audit.
9. **No specified priority behavior:** priority appears in neither app code nor the
   PDF's schema/functional requirements; do not add it to Android without approval.
10. **Historical README-to-source divergence:** an earlier README listed
    authentication, roles, CRUD, categories, reminders, local database, and
    dashboard as features, and described the project status as “Initial development
    phase – Environment configured and project initialized.” The current README
    distinguishes planned scope from the UI prototype's implementation status.
    Source evidence supports only the onboarding/authentication UI shell.

The PDF itself also identifies offline-first security boundaries: local role checks
and local data can be tampered with by a sufficiently privileged device user.
Notification delivery depends on operating-system permission and behavior; the
design expects graceful handling while retaining reminder records.

## 12. Original academic design recommendations and proposed Native Android implementation sequence

The recommendations in this section preserve the original academic design analysis. They describe a proposed Native Android implementation aligned with the supplied formal design report, including its SQLite model and broader Administrator permissions. They are not instructions for the current Expo-managed React Native working project. The current implementation direction and pending academic validation are recorded in the notice above and in `docs/DECISIONS.md`.

For the proposed Native Android path analyzed here, the goal would be behavioral
parity with the PDF's shared specification, not parity with README claims or
unimplemented assumptions. The existing app's implemented onboarding/auth form
appearance and validation would provide the visual baseline, followed by only the
target workflows agreed for that Android path.

1. **Confirm design inputs:** use the supplied PDF as the target specification; obtain
   any separate course/rubric material and clarify screen details not specified
   (including category names, filter rules, and whether admin task views need detail
   screens). Do not infer priority or recurring-task features.
2. **Create the Android project structure:** Activities, XML layouts, resources,
   Java packages, and a navigation map for the proposed screens. Match current
   welcome/login/register wording, colors, illustrations, keyboard flow, and input
   validation where the existing source is explicit.
3. **Implement and test local persistence first:** create the four PDF-defined tables,
   enable foreign keys, enforce stated unique/not-null constraints, support the
   specified delete restrictions/cascade, and seed the specified 24 categories once.
   The PDF does not enumerate category names in its schema section; obtain the
   authoritative list rather than inventing it.
4. **Implement safe account provisioning and authentication:** hash passwords,
   create public registrations as `USER` only, provide a controlled first-admin
   provisioning path without a reusable hardcoded password, check unique email,
   authenticate without disclosing email existence, and persist the current session
   appropriately for the course's local-first constraints.
5. **Add role-gated navigation and account management:** separate User and Admin
   flows; implement admin user operations with explicit handling of owned tasks and
   last-active-admin protection as described in the PDF.
6. **Implement personal task CRUD:** ownership-scoped queries and writes, required
   title/category validation, one category per task, optional deadline, `PENDING` /
   `COMPLETED` status, and explicit delete confirmation.
7. **Implement categories and dashboard/statistics:** admin category CRUD with unique
   non-empty names and in-use deletion protection; normal-user category selection;
   personal task counts and derived overdue count.
8. **Implement reminders/notifications:** multiple reminder records per task,
   date/time validation, Android permission handling, schedule/cancel notifications,
   and cancel outstanding notifications on completion or deletion.
9. **Verify acceptance scenarios and parity:** cover both roles, validation failures,
   data survival after process/app restart, ownership isolation, foreign-key/deletion
   behavior, notification permission denial, and offline task workflows. Compare
   Android outcomes to the PDF acceptance criteria and to the current RN screen
   behavior where it exists.

This audit stops at inspection/documentation. No Native Android project or code has
been created.

## 13. Source and reference index

| Evidence | Relevant locations |
|---|---|
| Root package metadata and scripts | `package.json`; resolved direct versions in `package-lock.json`. |
| Expo app metadata | `app.json`. |
| Root component and route declarations | `App.js` (`App`, navigator, `Welcome`, `Login`, `Register`). |
| Expo entry point | `index.js`. |
| Welcome interactions/UI | `src/screens/WelcomeScreen.js` (`handleGetStarted`, `handleLogIn`). |
| Login state, validation, alerts, navigation | `src/screens/LoginScreen.js` (`handleSignIn`, `handleForgotPassword`). |
| Registration state, validation, alerts, navigation | `src/screens/RegisterScreen.js` (`handleCreateAccount`, `handleSocialPress`, `handleTermsToggle`). |
| Shared controls/illustrations | `src/components/FormInput.js`, `PasswordInput.js`, `PrimaryButton.js`, `AuthHeader.js`, `BrandLogo.js`, `WelcomeIllustration.js`. |
| Repository's feature/setup claims | `README.md`; compare source before treating listed features as implemented. |
| Directory guidance | `src/README.md`. |
| Shared design target | `docs/Task_Manager_Formal_Design_Report.pdf`, especially sections 2–4 (scope/roles/requirements), 5 (use cases), 7–8 (schema/rules), 9–12 (architecture/security/acceptance/development sequence). |
