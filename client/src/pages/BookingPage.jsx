import { useParams } from 'react-router-dom';
import PlaceholderPage from '../components/PlaceholderPage.jsx';

export default function BookingPage() {
  const { unitId } = useParams();
  return (
    <PlaceholderPage word="Book your" italic="home" phase={3}>
      Flat #{unitId}: hold it for 15 minutes, pay a token (max 10% – the RERA rule) and it is yours. No double booking, ever.
    </PlaceholderPage>
  );
}
