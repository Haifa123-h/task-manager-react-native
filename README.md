# Task Manager – React Native

## 1. Project Description

Task Manager is a mobile application developed using React Native and Expo. It helps users organize, manage, and track their daily tasks.

The application supports two types of users: Administrator and Normal User.

## 2. Project Objectives

- Organize daily tasks.
- Create, update, delete, and complete tasks.
- Organize tasks into categories.
- Set deadlines and reminders.
- Allow administrators to manage users and categories.
- Store application data in a database.

## 3. User Roles

### Administrator
- Log in to the application.
- Manage user accounts.
- Manage task categories.
- View application tasks.

### Normal User
- Register and log in.
- Create tasks.
- Modify and delete personal tasks.
- Assign categories to tasks.
- Set deadlines and reminders.
- Mark tasks as completed.

## 4. Main Features

- User authentication.
- Task management (CRUD).
- Category management.
- Task status tracking.
- Reminders and notifications.
- Local database persistence.
- Dashboard and task statistics.

## 5. Technologies

- React Native
- Expo
- JavaScript
- React Navigation
- SQLite (expo-sqlite)
- Expo Notifications
- Git and GitHub
- Visual Studio Code

## 6. Project Structure

The project separates reusable code and responsibilities under `src/`, while
images and fonts are stored under `assets/`:

```text
assets/
├── fonts/
└── images/
src/
├── components/
├── screens/
├── navigation/
├── database/
├── services/
├── context/
├── hooks/
├── constants/
└── utils/
```

See [src/README.md](src/README.md) for the responsibility of each directory.

## 7. Installation and Execution

### Prerequisites
- Node.js
- npm
- Expo Go
- Visual Studio Code

### Installation

```bash
npm install
```

### Start the application

```bash
npx expo start
```

Scan the QR code using Expo Go to launch the application.

## 8. Development Plan

1. Environment setup and project configuration.
2. React Native components and JSX.
3. Styling and event handling.
4. Application screens.
5. Navigation between screens.
6. Database integration.
7. Authentication and user roles.
8. Task management.
9. Reminders and notifications.
10. Testing and final documentation.

## 9. Project Status

Initial development phase – Environment configured and project initialized.

## 10. Author

Student mini-project – Mobile Application Development.