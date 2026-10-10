import { type ReactNode } from 'react';
import { Page, Header } from '@/components/bits';

function Sec({ t, children }: { t: string; children: ReactNode }) {
  return <section className="card-p p-6"><h2 className="text-lg font-extrabold">{t}</h2><div className="mt-2 space-y-2 text-sm leading-relaxed text-muted-foreground">{children}</div></section>;
}
export function Terms() {
  return (
    <Page>
      <Header eyebrow="Terms and conditions" title="Terms of use">Vilma is a hackathon demo.</Header>
      <p className="mb-5 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm font-medium" data-testid="note-terms-review">Demo guidance only. These terms need legal review before any commercial use.</p>
      <div className="space-y-4 max-w-3xl">
        <Sec t="What Vilma is">Vilma is a practice tool that generates interview questions and written coaching feedback for students. It is for learning, not for assessing candidates.</Sec>
        <Sec t="Not hiring or job advice">Vilma is not a hiring tool, and no employer uses its scores. Feedback and scores are AI-generated, can be wrong, and are not a prediction of any interview result. Vilma does not guarantee interviews, offers or jobs.</Sec>
        <Sec t="Your responsibilities">Only enter content you are allowed to share. Do not include sensitive details you would not want processed by an AI service.</Sec>
        <Sec t="Availability">This demo is provided as is, may change or stop working, and carries no warranty.</Sec>
      </div>
    </Page>
  );
}
export function PrivacyPage() {
  return (
    <Page>
      <Header eyebrow="Privacy" title="How your data is handled">A plain summary for this hackathon demo.</Header>
      <div className="space-y-4 max-w-3xl">
        <Sec t="Data processing and storage">Your résumé text, job description and interview answers are sent to an AI service for coaching. Sessions, transcripts and feedback are saved privately to your account in Neon, with a browser cache for pending changes. Camera video and raw audio recordings are not saved by Vilma. Original résumé files are not stored, only extracted text.</Sec>
        <Sec t="Audio and text sent to an AI service">Your résumé text, job description, microphone audio and interview messages are sent to OpenAI to generate conversational speech, transcripts and coaching. Live voice sends microphone audio continuously while your microphone is on, with a 1.5-second end-of-speech pause and automatic interruption when you speak. Camera video stays on your device and is never sent. Vilma does not save raw audio; only conversation text is retained. If you switch to turn-based chat, spoken turns are submitted after a short silence and temporary server audio files are deleted after processing. Untranscribed audio cannot be recovered after a disconnect; you can type missing answers. Do not submit anything you are not comfortable sharing that way.</Sec>
        <Sec t="Interview history is saved to your account">Interview sessions, résumé and job-description text used in those sessions, plans, conversation transcripts, feedback and scores are saved in Neon under your authenticated account. Saved interviews are available on other devices after sign-in and syncing. Vilma does not save raw audio recordings or camera video. Original résumé files are not stored, only their extracted text.</Sec>
        <Sec t="Browser cache and deletion">This browser keeps an account-scoped copy and pending changes so a failed connection does not silently discard answers. Unsaved preparation drafts, your nickname and example reports stay local. Clearing browser storage does not delete interviews already saved in Neon; use History or Settings to delete saved practice data. Deletions take effect in your account after syncing, and other devices update when they reconnect. A content-free deletion marker is kept to prevent old offline copies from restoring deleted interviews. Your login and account profile are not removed by clearing practice data.</Sec>
        <Sec t="Account profile">If you create an account, your first and last name, email, country, region and the optional city, address and postal code you enter are saved in our database (Neon) so you can edit them on the Account page. Our authentication provider handles your sign-in credentials; Vilma never stores your password. Social sign-in is available through Google and GitHub.</Sec>
        <Sec t="No hiring use, no guarantees">Your practice is not shared with employers or used for screening. Vilma makes no promise about interview or job outcomes.</Sec>
        <Sec t="Review needed">This is demo guidance, not a finished legal policy, and needs review before commercial use.</Sec>
      </div>
    </Page>
  );
}
