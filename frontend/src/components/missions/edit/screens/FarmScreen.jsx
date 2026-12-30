import IpmFarmGame from '../../ipmfarm/IpmFarmGame.jsx';

/** The farm on day 1; the words of the controls and the pests are in its Guide. */
export default function FarmScreen({ mission, view }) {
  return <IpmFarmGame mode="edit" at={{ guide: view === 'map' ? null : view }} mission={mission} seed={20261} onComplete={() => {}} />;
}
