import { LegalScreen } from '../components/LegalScreen';

const SECTIONS = [
  {
    heading: 'Summary',
    paragraphs: [
      'Key Scripts is an offline screenplay writing application. Your scripts, scenes, locations, props and notes stay on your own device — the developer never receives them.',
      'Google AdMob shows ad cards marked "Ad" in the Home script list. You can also choose to watch a video ad online to activate or extend Pro Pass. Exporting a file does not play a video ad. The Google Mobile Ads SDK collects limited device information to serve and measure ads, as described below.',
      'This is a privacy policy for Key Scripts, published by the developer (Ezhil, indie craft). Privacy questions: indie.craft.app@gmail.com.',
    ],
  },
  {
    heading: 'Information We Collect',
    paragraphs: [
      'Key Scripts does not require an account and does not ask you to sign in. Nothing you write is uploaded to the developer or to any third party.',
      'The only information that leaves your device is the technical advertising data listed below, which is collected by the Google Mobile Ads SDK for the sole purpose of serving and measuring ads.',
    ],
    bullets: [
      'Advertising ID (AAID) — the resettable advertising identifier provided by Android. It can be reset from your device settings and is not linked to your script content by the developer.',
      'IP address — used by Google to serve ads and to derive an approximate (city or region level) location. The app never requests your precise GPS location.',
      'Device information — model, manufacturer, brand, operating system name and version, API level, screen size and density, language and locale, country or region, time zone, and device orientation.',
      'App information — Key Scripts version, package name, and the app version of the operating system.',
      'Network information — connection type (Wi-Fi or mobile), carrier name, and whether the network is available.',
      'Ad interaction data — that an ad was shown, that it was clicked or closed, how long it played, and general performance and crash diagnostics, so Google can measure ad performance and prevent fraud.',
      'Your script content, notes, characters, locations or props — never collected, never transmitted, never shared.',
    ],
  },
  {
    heading: 'Information We Do Not Collect',
    bullets: [
      'No name, email address, phone number, mailing address, or other contact details.',
      'No account credentials — the app has no sign-in.',
      'No photos, videos, audio, contacts, call logs, SMS messages, or calendar data.',
      'No precise location, health data, or files from your device beyond the files you deliberately pick to import or export.',
      'No browsing history, clipboard contents, keystrokes, or screenshots.',
      'No analytics or crash-reporting SDK other than what the advertising SDK requires to serve and measure ads.',
    ],
  },
  {
    heading: 'How Information Is Used',
    bullets: [
      'To request, select and display advertisements from Google AdMob.',
      'To measure whether an ad was served, viewed and interacted with, and to report that back to the developer as aggregated, non-identifying statistics.',
      'To prevent invalid traffic, fraud and abuse of the advertising system.',
      'To comply with legal obligations and to protect the rights and safety of users, the developer, Google and others.',
      'Your script content is never used for advertising, profiling, targeting or analytics, and is never sold, rented or shared.',
    ],
  },
  {
    heading: 'Advertising and Third Parties',
    paragraphs: [
      'Key Scripts uses the Google Mobile Ads SDK (Google AdMob) as its only advertising provider. Google acts as an independent controller for the advertising data it collects under its own privacy and advertising policies.',
    ],
    links: [
      { label: 'Google Privacy Policy', url: 'https://policies.google.com/privacy' },
      { label: 'Google Ads data policies', url: 'https://policies.google.com/technologies/ads' },
      { label: 'Google Advertising Policies for publishers', url: 'https://support.google.com/admob/answer/2936216' },
      { label: 'Google Play Services terms', url: 'https://policies.google.com/terms' },
    ],
  },
  {
    heading: 'Consent and Personalized Ads',
    paragraphs: [
      'Where the law requires it — including the European Economic Area, the United Kingdom and Switzerland — the app uses Google’s User Messaging Platform to ask for your consent before requesting personalized ads. If you do not consent, or if you have not granted consent, ads are requested on a non-personalized basis only and no advertising profile is built for you.',
      'Ad requests made by the app are also tagged with a teenage treatment signal, which limits the advertising treatment applied to younger users.',
    ],
  },
  {
    heading: 'How to Opt Out of Personalized Ads',
    paragraphs: [
      'You can opt out of personalized advertising and manage your advertising preferences at any time:',
    ],
    bullets: [
      'On an Android device: Settings → Privacy → Ads → tap the Google advertising ID to reset it.',
      'You can opt out of ad personalisation in your device settings, and Google apps and sites that show ads respect that choice.',
    ],
    links: [
      { label: 'Google My Ad Settings', url: 'https://myadsettings.google.com/' },
      { label: 'Google Ads settings', url: 'https://adssettings.google.com/myads' },
    ],
  },
  {
    heading: 'Do Not Sell or Share My Personal Information',
    paragraphs: [
      'The developer does not sell or share any personal information. The advertising data described above is collected and used by Google under Google’s own policies for the purpose of serving and measuring ads; it is never sold by the developer, and no data about your script content is ever shared.',
    ],
  },
  {
    heading: 'Permissions',
    paragraphs: [
      'Key Scripts does not request any dangerous runtime permission for its own features. Reading and writing files happens only through your device’s own system file picker or share sheet, which grants access to the single file or folder you choose.',
      'The Google Mobile Ads SDK adds the network permissions needed to download ads (internet access and network state) and the advertising ID permission on Android. It does not access your files, contacts, camera, microphone, or precise location.',
    ],
  },
  {
    heading: 'How Data Is Stored and Protected',
    bullets: [
      'Your scripts, scenes, characters, locations, props and notes are stored only inside the app’s private local storage on your device. They are never uploaded.',
      'Exports and backups are written only to the destination you choose through your device’s file picker or share sheet.',
      'Advertising data is transmitted over encrypted connections (HTTPS/TLS) and is handled by Google under its own security standards.',
      'The developer does not operate a server that receives your content and has no access to it.',
    ],
  },
  {
    heading: 'Data Retention and Deletion',
    bullets: [
      'Deleting a script moves it to Trash. You can restore it for 10 days unless you permanently delete it or empty Trash sooner. Scripts left in Trash are eligible for automatic deletion after 10 days.',
      'Clearing the app’s storage or uninstalling the app permanently removes scripts stored in the app, including Trash. Copies you exported outside the app remain in the destination you chose.',
      'Advertising data: retained by Google according to the Google Privacy Policy and the AdMob policies linked above.',
      'Because the developer never receives your scripts or your personal information, there is no personal data held on the developer’s servers to export or delete. Uninstalling the app removes all locally stored data from your device.',
      'You can also reset or delete your advertising ID at any time from your device settings, which severs the link between previously served ads and your device.',
    ],
  },
  {
    heading: 'Children’s Privacy',
    paragraphs: [
      'Key Scripts is a general-audience screenwriting tool and is not directed to children under 13. The developer does not knowingly collect personal information from children under 13.',
      'The app collects no information from children directly — no accounts, no personal data, no script content. Advertising requests are tagged with a teenage treatment signal, and no personalized ads are served to users who have not consented.',
    ],
  },
  {
    heading: 'Your Rights',
    paragraphs: [
      'Depending on where you live, you may have rights to access, correct, delete, restrict or object to the processing of your personal information, and to complain to a data protection authority.',
      'Because the developer collects no personal information and stores no script content on a server, there is no personal data held about you by the developer to access, correct or delete. For advertising data, please use the Google advertising settings and Google account controls linked above, which let you review, reset and delete your advertising ID and advertising preferences.',
    ],
  },
  {
    heading: 'Changes to This Policy',
    paragraphs: [
      'If this policy changes, an updated version will be included in a future release of the app. Continued use of the app after an update means you accept the updated policy.',
    ],
  },
  {
    heading: 'Contact',
    paragraphs: [
      'Key Scripts is developed by Ezhil (indie craft). For questions about this policy, to raise a privacy concern, or to make a data request, email the developer at indie.craft.app@gmail.com. The same address is shown on the About screen inside the app and on the Google Play listing.',
    ],
  },
  {
    heading: 'Online Privacy Policy',
    paragraphs: [
      'This same privacy policy is also published online for Google Play and web access.',
    ],
    links: [
      { label: 'Privacy Policy (Web)', url: 'https://keyscripts.netlify.app/privacy' },
    ],
  },
];

export default function PrivacyScreen() {
  return (
    <LegalScreen
      title="Privacy Policy"
      updated="Last updated: December 2026"
      intro="Your privacy matters. Key Scripts keeps your writing completely private on your device. This policy explains, in plain language, what the app stores, what the advertising SDK collects, and how to control it."
      sections={SECTIONS}
    />
  );
}
