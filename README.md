# VYRONIX INTERVIEWOS

Real-Time Digital Interview & Candidate Evaluation Platform by **Vyronix Labs**.

## Architecture Overview

- **Frontend**: HTML5, CSS3, Vanilla JavaScript, Lucide Icons, jsPDF, Firebase Compat SDKs (CDN).
- **Backend & Security**:
  - Firebase Authentication with custom role claims (`admin` -> `ceo` | `cofounder`, and short-lived `candidate` custom tokens).
  - Cloud Firestore with strict role-based security rules (`firestore.rules`).
  - Firebase Realtime Database (`database.rules.json`) for instant online presence & multi-admin WebRTC signaling.
  - Firebase Cloud Functions (`functions/index.js`) for token generation/validation, monitoring event & warning policy enforcement, real-time question/announcement delivery, interview termination, and immutable versioned evaluation approvals.
- **Media Streaming**: Browser WebRTC (`RTCPeerConnection`) with STUN + configurable TURN support so both the CEO and Co-Founder can simultaneously view candidate camera and screen-sharing feeds.

---

## Quick Start (Local Development with Firebase Emulators)

### 1. Install Dependencies

```powershell
npm install --prefix functions
```

If Firebase CLI is not installed globally:

```powershell
npm install -g firebase-tools
```

### 2. Start Firebase Local Emulator Suite

```powershell
firebase emulators:start --project vyronix-interviewos
```

This starts Auth (`9099`), Functions (`5001`), Firestore (`8080`), Realtime Database (`9000`), Hosting (`5000`), and the Emulator UI (`4000`).

### 3. Provision the Two Administrator Accounts (CEO & Co-Founder)

In a new terminal pointing at the running emulators:

```powershell
$env:FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:9099"
$env:FIRESTORE_EMULATOR_HOST="127.0.0.1:8080"
node scripts/setup-admins.js
```

Follow the prompts to create passwords for `ceo@vyronixlabs.in` and `cofounder@vyronixlabs.in` (never stored in frontend code).

### 4. Open the Application

Visit `http://127.0.0.1:5000` (served by Firebase Hosting Emulator, which includes `/join/<TOKEN>` URL rewrites).

Alternatively, for static frontend preview alongside emulators:

```powershell
npm run dev
```

---

## Production Deployment to Firebase

1. Create a Firebase project (Blaze plan required for Cloud Functions) and enable:
   - **Authentication** (Email/Password provider)
   - **Cloud Firestore**
   - **Realtime Database**
   - **Cloud Functions** & **Firebase Hosting**
2. Update `js/firebase-config.js` with your Firebase Web App credentials (`apiKey`, `authDomain`, `databaseURL`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
3. Configure production TURN servers in `js/firebase-config.js` (`iceServers`) for reliable WebRTC connectivity across corporate NATs/firewalls.
4. Deploy rules, indexes, functions, and hosting:

```powershell
firebase use <YOUR_PROJECT_ID>
firebase deploy
```

5. Provision the two production administrator accounts using a local Service Account JSON (never committed to source control):

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\path\to\serviceAccountKey.json"
$env:FIREBASE_PROJECT_ID="<YOUR_PROJECT_ID>"
node scripts/setup-admins.js
```
