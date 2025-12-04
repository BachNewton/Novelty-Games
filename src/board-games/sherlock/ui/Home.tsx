import { useState } from 'react';
import { createSherlockNetworking } from '../logic/SherlockNetworking';
import Lobby from './Lobby';
import Game from './Game';

interface HomeProps {
    onHomeButtonClicked: () => void;
}

const Home: React.FC<HomeProps> = ({ onHomeButtonClicked }) => {
    const [networking] = useState(() => createSherlockNetworking());
    const [inGame, setInGame] = useState(false);

    return (
        <>
            {!inGame ? (
                <Lobby
                    networking={networking}
                    onGameStart={() => setInGame(true)}
                    onBack={onHomeButtonClicked}
                />
            ) : (
                <Game
                    networking={networking}
                    onBack={() => setInGame(false)}
                />
            )}
        </>
    );
};

export default Home;

