import type { ReactNode } from 'react';
import { Sheet } from './ui/Sheet';

/**
 * Privacy policy and terms of use, in plain words. Opened from the landing
 * page's footer. Keep this in step with what the app really does: what it
 * stores (firebase/), who can read it (firestore.rules) and what it loads
 * (vercel.json's Content-Security-Policy).
 */
export function PrivacyTermsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Privacy & Terms" readingLabel="Privacy policy and terms of use">
      <div className="space-y-8 text-sm leading-relaxed">
        <p className="text-muted">Last updated 17 December 2026.</p>

        <Part title="Privacy">
          <Item title="What Hisaab keeps">
            Your account (name, email and a password), an optional profile photo, and the groups, expenses and
            payments that you and the people in your groups add.
          </Item>
          <Item title="Who sees it">
            People you share a group with see your name, your photo and that group&rsquo;s expenses and payments.
            Your email is never shown to them. Someone with a group&rsquo;s invite link can see the group&rsquo;s name
            before joining.
          </Item>
          <Item title="Passwords">
            Hisaab never sees or stores your password. Sign-in is handled by Firebase Authentication, which keeps only
            a salted hash of it.
          </Item>
          <Item title="Where it is stored">
            In Google Firebase (Cloud Firestore and Firebase Authentication). Everything travels over encrypted
            connections and is encrypted at rest by Google. The site is hosted by Vercel, which keeps standard server
            logs. A copy of your data is kept in this browser so the app works offline; signing out removes it.
          </Item>
          <Item title="What Hisaab does not do">
            No bank linking, no access to your contacts, no selling or sharing of your data, and no advertising or
            analytics trackers.
          </Item>
          <Item title="Abuse protection">
            To keep automated abuse out, Hisaab may use Google reCAPTCHA, which checks that requests come from a real
            browser. It is covered by Google&rsquo;s Privacy Policy and Terms of Service.
          </Item>
          <Item title="Your control">
            Change your name or photo at any time, and download a backup of all your groups from your profile. A group&rsquo;s
            host can delete the group and everything in it. Anyone else can leave a group once they are settled up; their
            past expenses and the name on them stay for the others. To have your account deleted, contact the site owner.
          </Item>
        </Part>

        <Part title="Terms">
          <Item title="Free, as it is">
            Hisaab is free to use and is provided as it is, without warranties. We work to keep it running and your
            data safe, but can&rsquo;t promise it will always be available or error-free. Keep a backup of anything
            important.
          </Item>
          <Item title="A record, not a payment service">
            Hisaab keeps track of who paid what. It never holds or moves money: payments happen in your UPI or bank
            app, so check the amount and the person there before you pay.
          </Item>
          <Item title="Use it fairly">
            Only add people and details you have a right to share, don&rsquo;t harass anyone, and don&rsquo;t try to
            break, overload or misuse the service. Very fast automated use is slowed down, and accounts that abuse
            Hisaab may be removed.
          </Item>
          <Item title="Changes">If these terms or this policy change, this page will be updated.</Item>
        </Part>
      </div>
    </Sheet>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="font-display text-base font-medium">{title}</h3>
      <dl className="mt-3 space-y-4">{children}</dl>
    </section>
  );
}

function Item({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-semibold">{title}</dt>
      <dd className="mt-1 text-muted">{children}</dd>
    </div>
  );
}
