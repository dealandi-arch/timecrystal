import Link from 'next/link';
import FeedbackForm from '../../components/profile/FeedbackForm';

export default function FeedbackPage() {
  return (
    <main className="container">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>✉️ Feedback to the admins</h1>
      <FeedbackForm />
    </main>
  );
}
