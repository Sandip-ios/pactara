import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy | Pactara" },
      { name: "description", content: "What Pactara collects, who can see it, and the choices you have." },
      { property: "og:title", content: "Privacy Policy | Pactara" },
      { property: "og:description", content: "What Pactara collects, who can see it, and the choices you have." },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 28, 2026">
      <p>Pactara (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;) runs the Pactara app and website (the &quot;Service&quot;). This policy explains what we collect, who can see it, and the choices you have.</p>
      <h2>1. Who we are</h2>
      <p>Pactara<br />
        2727 Travis St, Apt 321<br />
        Houston, TX 77006<br />
        <a href="mailto:support@pactara.app">support@pactara.app</a></p>
      <h2>2. Who can use Pactara</h2>
      <p>You need to be at least 13 to use Pactara. We ask for your birthday when you set up your profile to check this. Your birthday never shows on your profile.</p>
      <p>If you&apos;re 13 to 17, your profile is always private, it doesn&apos;t appear on the web, and you don&apos;t see calorie or macro numbers in meals.</p>
      <p>If you believe a child under 13 has an account, email us and we&apos;ll delete it.</p>
      <h2>3. What we collect</h2>
      <h3>Things you give us</h3>
      <ul>
        <li>Account details: name, email, password, username, bio, profile photo and birthday.</li>
        <li>Check-ins: the photo or video you record in the app, plus any note, mood and activity tag.</li>
        <li>Posts: photos and videos you pick from your camera roll, captions, and any workout or meal you attach.</li>
        <li>Crews: crews you create or join, invites, and crew chat messages and photos.</li>
        <li>Social activity: who you follow, cheers, comments, saves, and people you block or report.</li>
        <li>Workouts: workouts you build or save, workout plans you start, and the sets, reps and weights you log.</li>
        <li>Meals: meals you build or save (foods, amounts and nutrition numbers), meal plans you start, and meals you mark as eaten.</li>
        <li>Quiz answers: your goals, experience, equipment and schedule, and for meals your diet, allergies, restrictions, foods you dislike and how you like to eat. We use these only to recommend plans. Only you can see them.</li>
        <li>Quiz answers before you have an account: if you take the quiz on our website, your first name and answers stay on your device. We only use the answers to pick your plan, and we don&apos;t keep them unless you save the plan.</li>
        <li>A plan you save from the quiz: when you create an account or log in there, we store your quiz answers and the workouts and meals we picked with your account, so they are waiting when you open the app. Only you can see them, and they are deleted with your account.</li>
        <li>Your email, if you ask us to tell you when Pactara is on Android. We keep it, with the campaign link you came from, and use it only for that.</li>
        <li>Messages you send us for support.</li>
      </ul>
      <h3>Apple Health (iPhone, optional)</h3>
      <p>If you connect Apple Health, Pactara reads your workouts (type, start time, duration, distance, calories and the app that recorded them). We never write to Apple Health. Nothing is uploaded when we read it. A workout summary is only saved to our servers if you attach it to a check-in, and then it&apos;s visible to the same people as that check-in. We don&apos;t use Apple Health data for advertising and we don&apos;t sell it or share it with anyone else.</p>
      <h3>Your contacts (optional)</h3>
      <p>If you invite people from your contacts, the app reads names, phone numbers and emails on your phone so you can pick who to invite. Invites open your own Messages or Mail app. We don&apos;t upload your contact list.</p>
      <h3>Collected automatically</h3>
      <ul>
        <li>Your time zone and app version.</li>
        <li>Push notification tokens, so we can send you notifications.</li>
        <li>Usage data: screens you view and actions you take, sent to our analytics provider (PostHog) with your account ID and email.</li>
        <li>When you open an invite link, a scrambled (hashed) version of your IP address, used only to connect you to the right crew after you install the app.</li>
      </ul>
      <h3>Payments</h3>
      <p>Subscriptions are handled by Apple through the App Store and managed by RevenueCat. We never see your card details. We receive your subscription status (product, trial, active or expired).</p>
      <h3>Website visits</h3>
      <p>When you visit our website, we count basic visit statistics for every visitor: pages visited, where you came from, your country, browser, operating system and device type, time on page, page speed and errors. We also record clicks for every visitor, unless your browser sends a Global Privacy Control signal. This uses no cookies, doesn&apos;t keep your IP address and doesn&apos;t identify you. Lovable collects this data for us. <a href="https://lovable.dev/privacy">Lovable's privacy policy</a> explains how it handles it. Detailed data is kept for 90 days and daily summaries for a year.</p>
      <p>Our hosting provider sets one strictly necessary cookie. It makes sure every page you load comes from the same version of the site. It holds no information about you and expires within 7 days.</p>
      <h2>4. Who can see what</h2>
      <p><strong>Public profiles</strong> (adults who choose public): anyone signed in to Pactara can see your profile, posts set to &quot;Everyone&quot;, and the workouts, plans and meals on your profile. Your web page (pactara.app/u/yourname) shows your name, username, photo, bio, current plan and your latest &quot;Everyone&quot; post photos to anyone, and search engines can find it.</p>
      <p><strong>Private profiles</strong>: anyone signed in to Pactara can see your name, username, photo and bio. Only followers you approve see your posts and the rest of your profile. On the web, your page shows only your @username and &quot;This account is private&quot;. Search engines are told not to list it, and link previews show only the Pactara logo.</p>
      <p><strong>Your crews</strong> always see your check-ins and what you share in the crew, whether your profile is public or private.</p>
      <p><strong>Check-ins</strong> are seen by your crews. If you turn on &quot;Also post to my followers&quot;, your followers see them too, and so does anyone signed in if your profile is public.</p>
      <p><strong>Posts</strong> go to the audience you pick: Everyone, Crews or Only me.</p>
      <p><strong>Shared links</strong>: if you share a workout, anyone with the link can see it. Search engines are told not to list shared workouts. If your profile is private or you&apos;re under 18, the shared page doesn&apos;t show your name or photo.</p>
      <p><strong>Only you</strong> can see your logged sets and weights, the meals you mark as eaten, your quiz answers, your birthday and your email.</p>
      <p><strong>Blocking</strong>: when you block someone, neither of you can see the other&apos;s posts, comments or chat, and any follows between you are removed.</p>
      <h2>5. How we use your information</h2>
      <ul>
        <li>To run Pactara: check-ins, streaks, crews, feeds, workouts, meals and reminders.</li>
        <li>To recommend workout and meal plans from your quiz answers.</li>
        <li>To send notifications and account emails.</li>
        <li>To understand how the app is used and improve it.</li>
        <li>To keep Pactara safe, including reviewing reports and removing content that breaks our rules.</li>
        <li>To meet legal obligations.</li>
      </ul>
      <h2>6. Who we share it with</h2>
      <p>We don&apos;t sell your personal information. We share it only with services that help us run Pactara:</p>
      <ul>
        <li><strong>Lovable Cloud</strong>: hosting, database and file storage.</li>
        <li><strong>PostHog</strong>: app analytics (account ID, email and usage).</li>
        <li><strong>Google Firebase and Apple</strong>: delivering push notifications. A notification can include the sender&apos;s name, photo and message.</li>
        <li><strong>RevenueCat and Apple</strong>: subscriptions.</li>
        <li><strong>USDA FoodData Central</strong>: food search. Only your search words are sent, never your identity.</li>
        <li><strong>Klipy</strong>: GIF and sticker search. Your search words and account ID are sent.</li>
        <li><strong>Instagram and Facebook</strong>: only when you tap to share to Stories, the image or video you&apos;re sharing is handed to that app.</li>
        <li><strong>Google Fonts and jsDelivr</strong>: fonts used in the app and on our web pages.</li>
      </ul>
      <p>We may also share information if the law requires it, to protect people&apos;s safety, or as part of a merger or sale of Pactara.</p>
      <h2>7. Reports and safety</h2>
      <p>When you report a person, post or comment, we store who reported it, what was reported, the reason and any details you add. Pactara reviews reports and can remove content or remove someone from a crew. Reports are kept after accounts are deleted so we can deal with repeat abuse.</p>
      <h2>8. Deleting your account</h2>
      <p>You can delete your account in Settings or by emailing <a href="mailto:support@pactara.app">support@pactara.app</a>. When you do, we delete your profile, check-ins, posts, comments, cheers, saves, follows, blocks, workouts, meals, quiz answers, crews you own, and the photos and videos you uploaded.</p>
      <p>We keep:</p>
      <ul>
        <li>A record that the account was deleted (your account ID, email and the date), so we can honor the deletion and handle billing questions.</li>
        <li>Safety reports you made or that were made about you.</li>
        <li>Copies of your workouts or meals that other people saved to their own account. Your name is removed from them.</li>
      </ul>
      <p>Analytics data held by PostHog and subscription records held by RevenueCat and Apple are kept under their own policies. Email us if you want those deleted too.</p>
      <h2>9. Security</h2>
      <p>We use industry-standard protections, including encryption in transit, and access rules so people only see what they&apos;re allowed to. No system is perfectly secure, so we can&apos;t guarantee absolute security.</p>
      <h2>10. Your rights</h2>
      <p>Depending on where you live, you may have the right to access, correct, delete or export your information, or to object to some uses of it. Email <a href="mailto:support@pactara.app">support@pactara.app</a> and we&apos;ll help.</p>
      <h2>11. International users</h2>
      <p>Pactara is run from the United States, and your information is stored and processed there.</p>
      <h2>12. Changes to this policy</h2>
      <p>If we make important changes, we&apos;ll tell you in the app or by email before they take effect.</p>
      <h2>13. Contact</h2>
      <p>Questions? Email <a href="mailto:support@pactara.app">support@pactara.app</a>.</p>
    </LegalPage>
  );
}
