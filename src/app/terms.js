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
      'You can write scripts and use standard exports offline. Activating or extending Pro Pass requires an internet connection to watch a rewarded video ad.',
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
      'Watching a Google AdMob video ad is optional. Earning the reward activates Pro Pass for 8 hours or extends an active pass by 8 hours, up to 24 hours total. Standard exports are free; FDX and Keyscript exports require an active pass. Exporting a file does not play an ad.',
      'Advertising is delivered by Google and is governed by Google’s own privacy and advertising policies, which are described in the Privacy Policy.',
      'The developer does not sell your personal information. Your scripts and notes are never shared with advertisers and are never used for advertising or targeting.',
    ],
  },
  {
    heading: 'Data Storage, Backups and Permanent Loss',
    callout:
      'Uninstalling the app or clearing its storage permanently removes the scripts stored in the app. The developer cannot recover them.',
    bullets: [
      'All scripts and related data are stored only on your device, inside the app\u2019s private local storage.',
      'If your device is lost, damaged, reset or replaced, you may lose access to scripts you have not backed up.',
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
      updated="Last updated: December 2026"
      intro="Please read these terms carefully before using Key Scripts. They explain your rights and responsibilities, and in particular the importance of backing up your work."
      sections={SECTIONS}
    />
  );
}
