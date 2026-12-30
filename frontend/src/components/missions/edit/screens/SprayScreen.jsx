import { hasWebGL } from '../../../missions3d/capability.js';
import PopulationSim3D from '../../../missions3d/PopulationSim3D.jsx';
import PopulationGame from '../../population/PopulationGame.jsx';

/** Spray or Wait on its first day. The clock stands still: the editor pauses every game. */
export default function SprayScreen({ mission, module }) {
  const Game = hasWebGL() ? PopulationSim3D : PopulationGame;
  return <Game mode="edit" mission={mission} module={module} seed={20261} calm onComplete={() => {}} />;
}
