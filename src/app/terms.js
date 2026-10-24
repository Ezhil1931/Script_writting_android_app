import { LegalScreen } from '../components/LegalScreen';

const SECTIONS = [
  {
    heading: 'Acceptance of Terms',
    paragraphs: [
      'By downloading, installing or using Key Scripts, you agree to these Terms & Conditions. If you do not agree, please do not use the app.',
    ],
  },
  {
    heading: 'About the App',
    paragraphs: [
      'Key Scripts is an offline, on-device application for writing and exporting screenplays. All features work locally on your device and do not require an internet connection.',
    ],
  },
  {
    heading: 'Your Content',
    paragraphs: [
      'You own everything you write in Key Scripts. The developer claims no ownership over your scripts, scenes, locations, props or notes, and has no access to them.',
    ],
  },
  {
    heading: 'Advertising',
    paragraphs: [
      'Key Scripts is supported by advertising. Google AdMob provides a short video ad that you can watch before exporting a file. The ad is optional — if no ad is available, or if you choose not to watch one, you can still export your work.',
      'Advertising is delivered by Google and is governed by Google’s own privacy and advertising policies, which are described in the Privacy Policy.',
      'The developer does not sell your personal information. Your scripts and notes are never shared with advertisers and are never used for advertising or targeting.',
    ],
  },
  {
    heading: 'Data Storage, Backups and Permanent Loss',
    callout:
      'Important: if you uninstall the app, clear its data or cache, or lose, damage or replace your device, all of your scripts and data will be PERMANENTLY DELETED and CANNOT be recovered by the developer.',
    bullets: [
      'All scripts and related data are stored only on your device, inside the app\u2019s private local storage.',
      'Deleting the app, clearing its data or cache, resetting the device, or losing, damaging or replacing the device permanently deletes your scripts and data.',
      'The developer has no way to recover, restore or retrieve any deleted, lost or corrupted work.',
      'The developer holds no liability or responsibility for any lost, deleted or corrupted scripts or other work, for any reason.',
      'You are 100% responsible for backing up or exporting your scripts outside the app. Please export or back up your work regularly to a safe place that you control.',
    ],
  },
  {
    heading: 'No Warranty',
    paragraphs: [
      'The app is provided "as is" and "as available", without warranties of any kind, express or implied, including fitness for a particular purpose. The developer does not guarantee that the app will be error-free or that data will never be lost.',
    ],
  },
  {
    heading: 'Limitation of Liability',
    paragraphs: [
      'To the maximum extent permitted by law, the developer shall not be liable for any direct, indirect, incidental, special or consequential damages, including loss of data or loss of profits, arising from the use of, or inability to use, the app.',
    ],
  },
  {
    heading: 'Changes to These Terms',
    paragraphs: [
      'These terms may be updated in future releases. Continued use of the app after an update means you accept the updated terms.',
    ],
  },
  {
    heading: 'Contact',
    paragraphs: [
      'Key Scripts is developed by Ezhil. You can reach the developer through the links on the About screen.',
    ],
  },
];

export default function TermsScreen() {
  return (
    <LegalScreen
      title="Terms & Conditions"
      updated="Last updated: October 2026"
      intro="Please read these terms carefully before using Key Scripts. They explain your rights and responsibilities, and in particular the importance of backing up your work."
      sections={SECTIONS}
    />
  );
}
