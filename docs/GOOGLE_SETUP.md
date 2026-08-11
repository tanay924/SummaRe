# Google setup and deployment

This is the only part that cannot be completed from the repository alone. It creates the Google-owned resources, keeps the Gemini key on the server, and builds a distributable extension with only public Firebase configuration.

## What ships where

- Chrome extension: public Firebase web-app identifiers and the backend URL.
- Cloud Run API: the Gemini API key as a Secret Manager secret.
- Firebase Authentication: a short-lived anonymous identity for each extension installation.
- Firestore: transactional per-install and global daily usage counts. No paper text is stored.

Anonymous authentication avoids forcing a Google sign-in during the beta. It is not a perfect anti-abuse identity because reinstalling can create a new account; the hard global daily quota is therefore the primary cost guard. A later release can link anonymous accounts to Google sign-in without changing the backend token format.

## 1. Create the Gemini key

1. Open [Google AI Studio API keys](https://aistudio.google.com/api-keys).
2. Create or select a Google Cloud project dedicated to Research Skimmer.
3. Create an API key for that project.
4. Keep the project on the Gemini free tier for the beta. Do not add this key to the extension, Git, a screenshot, or chat.
5. In Google Cloud Console, restrict the key to the **Generative Language API**. Do not use an IP restriction because Cloud Run does not have a fixed outbound IP by default.

The free tier is capacity-limited and Google states that submitted content may be used to improve its products. The extension warns users not to submit confidential papers. Native papers and locally OCRed papers send extracted text only; scanned-page images remain on the device.

## 2. Configure Firebase

1. Open [Firebase Console](https://console.firebase.google.com/) and add Firebase to the same project.
2. Go to **Build > Authentication > Get started > Sign-in method**.
3. Enable **Anonymous** authentication and save.
4. Go to **Project settings > General > Your apps**, add a **Web app**, and copy these four values from its configuration:
   - `apiKey`
   - `authDomain`
   - `projectId`
   - `appId`
5. Go to **Build > Firestore Database**, create a database in production mode, and choose a location near the API region. The location cannot be changed later.

No client Firestore access is needed. Keep the default production rules that deny client reads and writes; only the Cloud Run service account uses Firestore through the Admin SDK.

## 3. Prepare Google Cloud

Install and initialise the [Google Cloud CLI](https://cloud.google.com/sdk/docs/install), then open PowerShell in the repository root and choose identifiers:

```powershell
$projectId = 'YOUR_PROJECT_ID'
$region = 'europe-west2'
$repository = 'research-skimmer'
$service = 'research-skimmer-api'
$serviceAccount = "research-skimmer-api@$projectId.iam.gserviceaccount.com"
$image = "$region-docker.pkg.dev/$projectId/$repository/api:0.1.0"

gcloud auth login
gcloud config set project $projectId
gcloud services enable run.googleapis.com artifactregistry.googleapis.com cloudbuild.googleapis.com secretmanager.googleapis.com firestore.googleapis.com identitytoolkit.googleapis.com
gcloud artifacts repositories create $repository --repository-format=docker --location=$region
gcloud iam service-accounts create research-skimmer-api --display-name='Research Skimmer API'
gcloud projects add-iam-policy-binding $projectId --member="serviceAccount:$serviceAccount" --role='roles/datastore.user'
gcloud projects add-iam-policy-binding $projectId --member="serviceAccount:$serviceAccount" --role='roles/secretmanager.secretAccessor'
```

Cloud Run normally requires a billing account even when usage remains inside free allowances. Before inviting users, add a small [Google Cloud budget alert](https://cloud.google.com/billing/docs/how-to/budgets). Budget alerts are notifications, not hard caps; the application-level global quota is the hard Gemini usage ceiling.

## 4. Store the key without exposing it

Create the secret once:

```powershell
gcloud secrets create research-skimmer-gemini-api-key --replication-policy=automatic
```

Then enter the key without placing it in shell history:

```powershell
$secureKey = Read-Host 'Paste the Gemini API key' -AsSecureString
$plainKey = [System.Net.NetworkCredential]::new('', $secureKey).Password
$plainKey | gcloud secrets versions add research-skimmer-gemini-api-key --data-file=-
Remove-Variable plainKey, secureKey
```

## 5. Build and deploy the API

```powershell
gcloud builds submit --config deploy/cloud-run/cloudbuild.yaml --substitutions="_IMAGE=$image" .

gcloud run deploy $service `
  --image=$image `
  --region=$region `
  --allow-unauthenticated `
  --service-account=$serviceAccount `
  --max-instances=1 `
  --concurrency=1 `
  --timeout=300 `
  --cpu=1 `
  --memory=512Mi `
  --set-secrets="GEMINI_API_KEY=research-skimmer-gemini-api-key:latest" `
  --set-env-vars="NODE_ENV=production,HOST=0.0.0.0,TRUST_PROXY=true,PAPER_ANALYSIS_PROVIDER=gemini,GEMINI_ANALYSIS_MODEL=gemini-3.5-flash-lite,GEMINI_VERIFICATION_MODEL=gemini-3.5-flash-lite,AUTH_MODE=firebase,FIREBASE_PROJECT_ID=$projectId,QUOTA_STORE=firestore,QUOTA_REQUESTS_PER_MINUTE=3,QUOTA_ANALYSES_PER_USER_PER_DAY=5,QUOTA_ANALYSES_GLOBAL_PER_DAY=100,QUOTA_MAX_CONCURRENT_ANALYSES=1"

$apiUrl = gcloud run services describe $service --region=$region --format='value(status.url)'
Invoke-RestMethod "$apiUrl/health"
```

`--allow-unauthenticated` makes the HTTPS endpoint reachable by Chrome; it does not make analysis anonymous to the application. The API itself still requires and verifies a Firebase bearer token before an analysis can consume Gemini capacity.

## 6. Build the authenticated extension

Create `apps/extension/.env.production` (it is Git-ignored):

```dotenv
VITE_API_BASE_URL=https://YOUR_CLOUD_RUN_URL
VITE_ANALYSIS_PROVIDER_LABEL=Google Gemini
VITE_AUTH_MODE=firebase-anonymous
VITE_FIREBASE_API_KEY=YOUR_FIREBASE_WEB_API_KEY
VITE_FIREBASE_AUTH_DOMAIN=YOUR_PROJECT.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=YOUR_PROJECT_ID
VITE_FIREBASE_APP_ID=YOUR_FIREBASE_WEB_APP_ID
```

Then build and load it:

```powershell
pnpm --filter @research-skimmer/extension build
```

Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `apps/extension/.output/chrome-mv3`. The Firebase web API key in this build is an app identifier, not the Gemini secret; Firebase ID tokens are still verified by the backend.

## 7. Lock CORS to the final extension

For local unpacked testing, the backend may leave `ALLOWED_EXTENSION_IDS` empty. Before a public beta:

1. Create a draft Chrome Web Store listing to obtain the permanent extension ID.
2. Redeploy the Cloud Run service with `ALLOWED_EXTENSION_IDS=that_id` added to `--set-env-vars`.
3. Rebuild the extension if its API URL or Firebase configuration changed.

After setup, test one normal paper, one scanned paper, a second browser profile, the sixth analysis in one UTC day, and the global-capacity message with a temporarily low global limit.

For the scanned-paper test, confirm that local OCR works without an OCR API call, that recognition progress is visible, and that only recovered text is sent for analysis after the user confirms the normal paper-text disclosure.
