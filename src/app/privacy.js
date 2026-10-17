import { LegalScreen } from '../components/LegalScreen';

const SECTIONS = [
  {
    heading: 'Summary',
    paragraphs: [
      'Key Scripts is an offline screenplay writing application. It works entirely on your own device. The developer does not collect, store, transmit, sell or share any of your information or your work.',
    ],
  },
  {
    heading: 'Information We Collect',
    bullets: [
      'We do not collect any personal information.',
      'We do not require you to create an account or sign in.',
      'We do not use analytics, advertising or tracking technologies.',
      'We do not send your scripts, notes, locations, props or any other content anywhere.',
      'The app does not connect to any developer server.',
    ],
  },
  {
    heading: 'Where Your Data Is Stored',
    paragraphs: [
      'Everything you create in Key Scripts — scripts, scenes, locations, props and notes — is stored only on your own device, inside the app\u2019s private local storage. It is never uploaded to the developer or to any third party.',
      'If you use an export or backup feature, files are written only to the destination you choose through your device\u2019s own file picker or share sheet.',
    ],
  },
  {
    heading: 'Permissions',
    paragraphs: [
      'The app only requests the access it needs to import or export a file that you explicitly choose through your device\u2019s system picker or share sheet. It does not use the network to transmit your content.',
    ],
  },
  {
    heading: 'Third-Party Services',
    paragraphs: [
      'Key Scripts does not include third-party advertising, analytics or social media services.',
    ],
  },
  {
    heading: "Children's Privacy",
    paragraphs: [
      'Because the app collects no information at all, it does not knowingly collect information from anyone, including children.',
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
      'Key Scripts is developed by Ezhil. For questions about this policy, you can reach the developer through the links on the About screen.',
    ],
  },
];

export default function PrivacyScreen() {
  return (
    <LegalScreen
      title="Privacy Policy"
      updated="Last updated: October 2026"
      intro="Your privacy matters. Key Scripts is built to keep your work completely private. This policy explains, in plain language, what the app does and does not do with your information."
      sections={SECTIONS}
    />
  );
}
