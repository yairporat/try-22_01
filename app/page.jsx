// פתיחת האפליקציה – תמיד ישר למסך "הרפתקה חדשה". מסך המומלצים עבר ל-/recommended (לשונית ⭐)
import { redirect } from 'next/navigation';

export default function Root() {
  redirect('/new');
}
