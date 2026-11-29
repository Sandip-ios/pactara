import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Use | Pactara" },
      { name: "description", content: "The rules that govern your use of Pactara." },
      { property: "og:title", content: "Terms of Use | Pactara" },
      { property: "og:description", content: "The rules that govern your use of Pactara." },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="November 29, 2026">
      <p>Welcome to Pactara. These Terms of Use ("Terms") cover your use of the Pactara app and website (the "Service"), run by Pactara ("we", "us", "our"). By using the Service you agree to these Terms. If you don't agree, please don't use the Service.</p>

      <h2>1. Who can use Pactara</h2>

      <p>You need to be at least 13 to use Pactara. By using the Service you confirm that you meet this requirement and can agree to these Terms. If you're 13 to 17, you should review these Terms with a parent or guardian.</p>

      <h2>2. Your account</h2>

      <p>You're responsible for keeping your login secure and for everything that happens under your account. If you think someone else is using it, email us at <a href="mailto:support@pactara.app">support@pactara.app</a>.</p>

      <h2>3. Subscriptions, billing and refunds</h2>

      <ul>
        <li>Pactara offers a 7-day free trial. After the trial, a paid subscription begins unless you cancel.</li>
        <li>Subscriptions are billed through your Apple ID and managed by RevenueCat.</li>
        <li>Subscriptions renew automatically unless you cancel at least 24 hours before the end of the current period. You can manage or cancel in your Apple ID subscription settings.</li>
        <li><strong>All sales are final. We don't offer refunds.</strong> Refund requests are handled only by Apple under its policies.</li>
      </ul>

      <h2>4. Your content</h2>

      <p>You own what you post: check-ins, posts, photos, videos, captions, comments, messages, workouts and meals. By posting, you give Pactara a worldwide, non-exclusive, royalty-free license to host, store, copy and display it as needed to run the Service and show it to the audience you choose. You're responsible for what you post and confirm you have the right to share it.</p>

      <h2>5. Zero tolerance for objectionable content and abusive users</h2>

      <p>Pactara has no tolerance for objectionable content or abusive behavior. You agree not to:</p>

      <ul>
        <li>Post anything illegal, threatening, harassing, bullying, hateful or discriminatory.</li>
        <li>Post nudity, sexually explicit content, or anything that sexualizes a minor.</li>
        <li>Post graphic violence, or content that promotes self-harm, eating disorders or dangerous challenges.</li>
        <li>Impersonate anyone or misrepresent who you are.</li>
        <li>Spam people, send unwanted messages, or use the Service to advertise without our permission.</li>
        <li>Post content you don't have the rights to.</li>
        <li>Try to hack, disrupt or reverse-engineer the Service.</li>
        <li>Break any law.</li>
      </ul>

      <h2>6. Reporting and blocking</h2>

      <p>You can report a person, post or comment from its ••• menu, and you can block anyone. Blocking hides each of you from the other. We never tell someone who reported them.</p>

      <p>We review every report within 24 hours. If something breaks these Terms, we remove it. We may also remove the person from a crew, and suspend or permanently remove accounts that break these Terms, especially repeat or serious cases. We can do this at our discretion, with or without notice.</p>

      <p>You can also report a problem by emailing <a href="mailto:support@pactara.app">support@pactara.app</a>.</p>

      <h2>7. Crews, followers and shared content</h2>

      <p>Who sees what you share depends on your settings: your crews, your followers, everyone, or only you. Our Privacy Policy explains this in detail. Don't share anything you wouldn't want the people in that audience to see.</p>

      <h2>8. Health and fitness</h2>

      <p>Pactara is for general fitness and motivation. It isn't medical advice. Workout plans, meal plans and nutrition numbers are general guidance and may not suit you. Talk to a doctor before starting a new exercise or eating plan, especially if you have a health condition, and stop if anything feels wrong.</p>

      <h2>9. Intellectual property</h2>

      <p>Pactara and its logos, designs and software are owned by us and protected by intellectual property laws. Nothing in these Terms gives you rights to our marks or materials.</p>

      <h2>10. Third-party services</h2>

      <p>The Service uses third-party services, including Apple, RevenueCat, PostHog, Google Firebase and Lovable Cloud. Our Privacy Policy lists all of them. Your use of those services is also subject to their terms.</p>

      <h2>11. Ending your use</h2>

      <p>You can stop using Pactara at any time and delete your account in Settings. We may suspend or end your access if you break these Terms or if we shut down the Service.</p>

      <h2>12. Disclaimers</h2>

      <p>The Service is provided "as is" and "as available" without warranties of any kind, express or implied, including merchantability, fitness for a particular purpose and non-infringement. We don't promise the Service will be uninterrupted, secure or error-free.</p>

      <h2>13. Limitation of liability</h2>

      <p>To the fullest extent the law allows, Pactara isn't liable for any indirect, incidental, special, consequential or punitive damages, or any loss of profits, data or goodwill, arising from your use of the Service. Our total liability for any claim about the Service won't exceed the amount you paid us in the 12 months before the claim.</p>

      <h2>14. Indemnification</h2>

      <p>You agree to protect Pactara from any claims, damages or costs that come from your use of the Service, your content, or your breaking these Terms.</p>

      <h2>15. Governing law</h2>

      <p>These Terms are governed by the laws of the State of Texas, without regard to its conflict of law rules. Any disputes will be handled in the state or federal courts in Harris County, Texas.</p>

      <h2>16. Changes</h2>

      <p>We may update these Terms from time to time. We'll announce important changes in the app or by email. If you keep using Pactara after a change, you accept the updated Terms.</p>

      <h2>17. Contact</h2>

      <p>Pactara<br />
        2727 Travis St, Apt 321<br />
        Houston, TX 77006<br />
        <a href="mailto:support@pactara.app">support@pactara.app</a></p>
    </LegalPage>
  );
}
