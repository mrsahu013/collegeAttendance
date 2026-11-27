import Link from "next/link";
import { RETENTION_DAYS, LAST_UPDATED } from "@/lib/config";

export const metadata = {
  title: "Privacy Policy | Mark Student",
  description: "How Mark Student collects, uses and protects your data.",
};

const CONTACT_URL = "/contact";

function Section({ title, children }) {
  return (
    <section className="mb-8">
      <h2 className="text-base sm:text-lg font-bold text-slate-200 mb-3">
        {title}
      </h2>
      <div className="text-sm text-slate-400 leading-relaxed space-y-3">
        {children}
      </div>
    </section>
  );
}

export default function PrivacyPolicy() {
  return (
    <div className="flex-1 bg-slate-950 text-slate-100 p-4 sm:p-6 md:p-10 font-sans">
      <div className="max-w-3xl mx-auto bg-slate-900 border border-slate-800 rounded-2xl shadow-xl p-5 sm:p-8 md:p-10">
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-500 mb-2">
          Privacy Policy
        </h1>
        <p className="text-xs text-slate-500 mb-8">
          Last updated: {LAST_UPDATED}
        </p>

        <Section title="1. About this app">
          <p>
            Mark Student is an attendance management tool for colleges. It uses
            four account levels: an administrator, Heads of Department (HODs),
            Teacher Guardians (TGs) and Class Representatives (CRs). CRs keep a
            list of students in their class, mark daily attendance and share the
            result. HODs and TGs can manage the classes assigned to their
            department or class. This policy explains what data the app stores
            and how it is used.
          </p>
        </Section>

        <Section title="2. Information we collect">
          <p>
            <span className="text-slate-200 font-medium">
              Account details:
            </span>{" "}
            HOD, TG and CR accounts use a username and a password. The
            administrator uses an email address and a password. Passwords are
            handled by Firebase Authentication; we never see them in plain text.
            Username accounts also store an internal, non-deliverable login
            address that ends in <code>@students.invalid</code>; no mail is sent
            there.
          </p>
          <p>
            <span className="text-slate-200 font-medium">
              Staff details:
            </span>{" "}
            for HODs and TGs we store the name, role, username, college name,
            branch / department, an active flag and who created the account.
          </p>
          <p>
            <span className="text-slate-200 font-medium">
              CR profile details:
            </span>{" "}
            your name, roll number, college name, branch, section, default
            semester, Teacher Guardian (TG) name, a department key and a unique
            10-digit user ID the app creates for you.
          </p>
          <p>
            <span className="text-slate-200 font-medium">
              Student details entered by the CR:
            </span>{" "}
            student names and roll numbers.
          </p>
          <p>
            <span className="text-slate-200 font-medium">
              Attendance records:
            </span>{" "}
            the date, the semester (1 to 8), and the lists of present and absent
            students for that date.
          </p>
          <p>
            <span className="text-slate-200 font-medium">
              Contact messages:
            </span>{" "}
            if you use the Contact page (logged in or not), we store your name,
            the reply email you provide, the message type, your message, the time
            sent, and a message code (like MS-XXXXXXXXXX). If we reply, the reply
            is stored with it.
          </p>
        </Section>

        <Section title="3. How we use your information">
          <ul className="list-disc pl-5 space-y-1">
            <li>To create your account and log you in.</li>
            <li>To show your student list and let you mark attendance.</li>
            <li>
              To show attendance percentages and progress for each semester.
            </li>
            <li>
              To create the attendance report (JPG image or WhatsApp text) that
              you choose to share.
            </li>
            <li>
              To let the administrator manage all accounts, and to let HODs and
              TGs manage the classes in their scope, including resetting a
              password, correcting data, or deleting an account when asked.
            </li>
            <li>To read your feedback or questions and reply to you.</li>
          </ul>
          <p>We do not sell your data, show ads, or use it for marketing.</p>
        </Section>

        <Section title="4. Where data is stored">
          <p>
            Data is stored with Google Firebase (Authentication and Realtime
            Database). Firebase is a third-party service, so its own privacy
            policy and security practices also apply. The attendance JPG is
            generated inside your browser and is not uploaded to our servers.
          </p>
          <p>
            If you tap Share on WhatsApp, the attendance text is passed to
            WhatsApp, which has its own privacy policy.
          </p>
        </Section>

        <Section title="5. Who can see the data">
          <ul className="list-disc pl-5 space-y-1">
            <li>
              A CR can see their own profile, students and attendance. The
              student list is read-only for a CR.
            </li>
            <li>
              A TG can see and manage the classes assigned to them, including
              their students and attendance.
            </li>
            <li>
              A HOD can see and manage every class in their college + branch
              (department), including its students and attendance.
            </li>
            <li>
              The app administrator can view and edit all profiles, class
              records, student lists and attendance records (for example to fix
              a mistake), and can delete accounts and classes.
            </li>
            <li>
              The administrator can read all contact messages and write replies.
            </li>
            <li>
              Anyone who has your message code can read your message and our
              reply, so keep the code private.
            </li>
            <li>
              Anything you share yourself, such as a downloaded JPG or copied
              WhatsApp text, is outside the app and is your responsibility.
            </li>
          </ul>
        </Section>

        <Section title="6. How long we keep data">
          <ul className="list-disc pl-5 space-y-1">
            <li>
              Attendance records are kept for {RETENTION_DAYS} days (about 6
              months) and then removed automatically. The cleanup runs when a
              class is opened in the dashboard, so a record may stay a little
              longer if nobody opens that class. A CR or their HOD / TG can also
              delete any saved record.
            </li>
            <li>
              Student lists, class records, CR profiles and staff accounts are
              kept until they are deleted by someone with access or by the
              administrator.
            </li>
            <li>
              When a CR account is deleted, its login and profile are removed but
              the class, student list and attendance stay with the department.
              Deleting a class removes its students and attendance too. A HOD
              with classes or TGs, or a TG with classes, must be cleared or
              reassigned first.
            </li>
            <li>
              Contact messages are kept until the administrator deletes them.
              You can ask us to delete yours at any time. They are not tied to
              your account, so deleting an account does not remove them
              automatically.
            </li>
          </ul>
        </Section>

        <Section title="7. Student data and consent">
          <p>
            HODs and Teacher Guardians add student names and roll numbers
            section-wise. By doing so, they confirm that the college is allowed
            to share this information for attendance purposes within the class
            and department. CRs can view the list but cannot change it. Please
            only enter what is needed for attendance.
          </p>
        </Section>

        <Section title="8. Cookies and local storage">
          <p>
            The app uses browser storage to keep you signed in through Firebase
            Authentication, to remember the semester you last selected, to
            remember which announcement you dismissed, and to remember when you
            last sent a contact message (to limit spam). We do not use
            advertising or tracking cookies.
          </p>
        </Section>

        <Section title="9. Security">
          <p>
            We use Firebase Authentication to protect accounts and database
            rules to limit who can read and write data. No system is completely
            secure, so please use a strong password and log out on shared
            devices.
          </p>
        </Section>

        <Section title="10. Your choices">
          <ul className="list-disc pl-5 space-y-1">
            <li>
              A HOD or Teacher Guardian can add, edit or delete students and
              saved attendance records for the classes they manage. A CR can
              view the student list and mark or overwrite attendance for their
              own class.
            </li>
            <li>
              You can ask your TG, HOD or the administrator to set a new
              password for your account. Username accounts cannot receive email.
            </li>
            <li>
              You can ask for your account and all related data to be deleted by
              contacting us using the link below or asking your HOD / TG.
            </li>
            <li>
              You can ask us to correct your profile, student list or an
              attendance record if something is wrong.
            </li>
            <li>
              You can ask us to delete any contact message you sent, using your
              message code.
            </li>
          </ul>
        </Section>

        <Section title="11. Children">
          <p>
            This app is meant for college CRs and students. It is not intended
            for children under 13, and we do not knowingly collect their data.
          </p>
        </Section>

        <Section title="12. Changes to this policy">
          <p>
            We may update this policy from time to time. The date at the top of
            this page shows when it was last changed.
          </p>
        </Section>

        <Section title="13. Contact">
          <p>
            For questions or data deletion requests, contact us through{" "}
            <Link href={CONTACT_URL} className="text-cyan-400 hover:underline">
              our contact page
            </Link>
            .
          </p>
        </Section>

        <div className="pt-6 border-t border-slate-800">
          <Link href="/" className="text-sm text-cyan-400 hover:underline">
            &larr; Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
