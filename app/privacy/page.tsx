import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Privacy Policy — Boxford CRM",
  description: "Privacy Policy for Boxford CRM, a product of Boxford Partners LLC.",
}

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-3xl mx-auto px-6 py-20">
        <p className="text-xs uppercase tracking-widest text-neutral-500 mb-4">Legal</p>
        <h1 className="text-4xl font-light tracking-tight text-neutral-900 mb-2">Privacy Policy</h1>
        <p className="text-sm text-neutral-500 mb-12">Last updated: October 1, 2026</p>

        <div className="space-y-10 text-neutral-700 font-light leading-relaxed">
          <p>
            Boxford Partners LLC DBA Boxford CRM ("we," "us," or "our") operates the Boxford CRM
            multi-workspace CRM platform. This Privacy Policy describes how we collect, use, and
            share information when you use our services.
          </p>

          <section>
            <h2 className="text-[22px] font-light tracking-[-0.22px] text-neutral-900 mb-4">Information We Collect</h2>
            <p className="mb-3">We collect the following types of information:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                <strong className="font-medium">Account Information:</strong> When you create an account, we collect
                your name, email address, and authentication credentials.
              </li>
              <li>
                <strong className="font-medium">CRM Data:</strong> Information you store within the platform, including
                contacts, deals, communications, notes, proposals, invoices, and other business records.
              </li>
              <li>
                <strong className="font-medium">Usage Data:</strong> We automatically collect information about how you
                interact with our services, including pages visited, features used, timestamps, and device information.
              </li>
              <li>
                <strong className="font-medium">Payment Information:</strong> If you subscribe to a paid plan, we
                collect billing details. Payment processing is handled by our third-party payment processor.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-[22px] font-light tracking-[-0.22px] text-neutral-900 mb-4">How We Use Your Information</h2>
            <p className="mb-3">We use the information we collect to:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Provide, maintain, and improve the Boxford CRM platform</li>
              <li>Authenticate your identity and manage your account</li>
              <li>Process transactions and send related information</li>
              <li>Send administrative messages, updates, and security alerts</li>
              <li>Provide AI-powered features such as deal health analysis and copilot assistance</li>
              <li>Analyze usage patterns to improve our services</li>
              <li>Respond to your requests and support inquiries</li>
              <li>Comply with legal obligations</li>
            </ul>
          </section>

          <section>
            <h2 className="text-[22px] font-light tracking-[-0.22px] text-neutral-900 mb-4">AI-Powered Features</h2>
            <p>
              Boxford CRM uses xAI (Grok) to power certain features, including deal health analysis
              and copilot assistance. When you use these features, relevant CRM data may be sent to
              xAI for processing. AI-generated outputs are provided for informational purposes and
              should not be considered professional advice. We do not use your data to train
              third-party AI models.
            </p>
          </section>

          <section>
            <h2 className="text-[22px] font-light tracking-[-0.22px] text-neutral-900 mb-4">Third-Party Service Providers</h2>
            <p className="mb-3">
              We share information with the following service providers who assist us in operating
              our platform:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li><strong className="font-medium">Clerk</strong> — authentication and identity management</li>
              <li><strong className="font-medium">Neon</strong> — database infrastructure</li>
              <li><strong className="font-medium">Vercel</strong> — hosting and deployment</li>
              <li><strong className="font-medium">xAI (Grok)</strong> — AI-powered analysis and copilot features</li>
              <li><strong className="font-medium">AWS SES</strong> — transactional email delivery</li>
            </ul>
            <p className="mt-3">
              These providers are contractually obligated to use your information only as necessary
              to provide their services to us and in accordance with applicable privacy laws.
            </p>
          </section>

          <section>
            <h2 className="text-[22px] font-light tracking-[-0.22px] text-neutral-900 mb-4">Cookies and Tracking Technologies</h2>
            <p>
              We use cookies and similar technologies to maintain your session, remember your
              preferences, and analyze how our services are used. You can control cookie preferences
              through your browser settings or our cookie consent banner. Essential cookies required
              for the platform to function cannot be disabled.
            </p>
          </section>

          <section>
            <h2 className="text-[22px] font-light tracking-[-0.22px] text-neutral-900 mb-4">Data Retention</h2>
            <p>
              We retain your information for as long as your account is active or as needed to
              provide our services. If you delete your account, we will delete or anonymize your
              personal information within 30 days, unless we are required to retain it for legal or
              regulatory purposes.
            </p>
          </section>

          <section>
            <h2 className="text-[22px] font-light tracking-[-0.22px] text-neutral-900 mb-4">Your Rights</h2>
            <p className="mb-3">Depending on your location, you may have the following rights:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li><strong className="font-medium">Right to Know:</strong> You may request details about the personal information we collect, use, and disclose.</li>
              <li><strong className="font-medium">Right to Delete:</strong> You may request that we delete your personal information, subject to certain exceptions.</li>
              <li><strong className="font-medium">Right to Opt-Out of Sale:</strong> We do not sell your personal information. If this changes, we will provide a clear opt-out mechanism.</li>
              <li><strong className="font-medium">Non-Discrimination:</strong> We will not discriminate against you for exercising your privacy rights.</li>
            </ul>
            <p className="mt-3">
              <strong className="font-medium">California Residents (CCPA):</strong> California residents have specific
              rights under the California Consumer Privacy Act. We do not sell personal information
              as defined by the CCPA. To exercise your rights, contact us at hello@boxfordpartners.com.
            </p>
          </section>

          <section>
            <h2 className="text-[22px] font-light tracking-[-0.22px] text-neutral-900 mb-4">Children's Privacy</h2>
            <p>
              Our services are not directed to children under 13. We do not knowingly collect
              personal information from children under 13. If we learn that we have collected
              information from a child under 13, we will take steps to delete that information
              promptly.
            </p>
          </section>

          <section>
            <h2 className="text-[22px] font-light tracking-[-0.22px] text-neutral-900 mb-4">Changes to This Policy</h2>
            <p>
              We may update this Privacy Policy from time to time. We will notify you of any
              material changes by posting the updated policy on this page and updating the "Last
              updated" date. Your continued use of our services after changes are posted constitutes
              your acceptance of the updated policy.
            </p>
          </section>

          <section>
            <h2 className="text-[22px] font-light tracking-[-0.22px] text-neutral-900 mb-4">Contact Us</h2>
            <p>
              If you have questions about this Privacy Policy, please contact us:
            </p>
            <div className="mt-3">
              <p>Boxford Partners LLC DBA Boxford CRM</p>
              <p>345 California St Suite 600</p>
              <p>San Francisco, CA 94104</p>
              <p>
                Email:{" "}
                <a href="mailto:hello@boxfordpartners.com" className="text-blue-600 underline">
                  hello@boxfordpartners.com
                </a>
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
