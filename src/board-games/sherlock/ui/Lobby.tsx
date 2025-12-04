import { useState, useEffect } from 'react';
import { SherlockNetworking } from '../logic/SherlockNetworking';
import { Player } from '../data/GameData';

interface LobbyProps {
    networking: SherlockNetworking;
    onGameStart: () => void;
    onBack: () => void;
}

const Lobby: React.FC<LobbyProps> = ({ networking, onGameStart, onBack }) => {
    const [roomName, setRoomName] = useState('');
    const [password, setPassword] = useState('');
    const [username, setUsername] = useState('');
    const [players, setPlayers] = useState<Player[]>([]);
    const [error, setError] = useState('');
    const [isHost, setIsHost] = useState(false);
    const [isJoining, setIsJoining] = useState(false);

    useEffect(() => {
        networking.onRoomPlayers((newPlayers) => {
            setPlayers(newPlayers);
            // First player is typically the host
            setIsHost(newPlayers.length > 0);
        });

        networking.onRolesAssigned((newPlayers) => {
            setPlayers(newPlayers);
        });

        networking.onGameStarted(() => {
            onGameStart();
        });

        networking.onBadJoin((message) => {
            setError(message);
            setIsJoining(false);
        });

        networking.onBadCreate((message) => {
            setError(message);
            setIsJoining(false);
        });

        networking.onError((message) => {
            setError(message);
        });
    }, [networking, onGameStart]);

    const handleCreateRoom = () => {
        if (!username.trim()) {
            setError('Please enter a username');
            return;
        }
        if (!roomName.trim()) {
            setError('Please enter a room name');
            return;
        }
        setError('');
        setIsJoining(true);
        networking.connect(username);
        networking.createRoom(roomName, password);
    };

    const handleJoinRoom = () => {
        if (!username.trim()) {
            setError('Please enter a username');
            return;
        }
        if (!roomName.trim()) {
            setError('Please enter a room name');
            return;
        }
        setError('');
        setIsJoining(true);
        networking.connect(username);
        networking.joinRoom(roomName, password);
    };

    const handleStartGame = () => {
        if (players.length === 2) {
            networking.startGame();
        }
    };

    const inputStyle: React.CSSProperties = {
        padding: '10px',
        margin: '5px',
        fontSize: '1em',
        borderRadius: '5px',
        border: '1px solid #ccc',
        width: '250px'
    };

    const buttonStyle: React.CSSProperties = {
        padding: '10px 20px',
        margin: '5px',
        fontSize: '1em',
        borderRadius: '5px',
        border: 'none',
        backgroundColor: '#4CAF50',
        color: 'white',
        cursor: 'pointer'
    };

    const errorStyle: React.CSSProperties = {
        color: 'red',
        margin: '10px',
        minHeight: '20px'
    };

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '100vh',
            backgroundColor: '#1a1a1a',
            color: 'white',
            padding: '20px'
        }}>
            <h1 style={{ fontSize: '2.5em', marginBottom: '20px' }}>🔍 Sherlock Holmes Mystery Game</h1>

            {players.length === 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                    <input
                        type="text"
                        placeholder="Your Username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        style={inputStyle}
                    />
                    <input
                        type="text"
                        placeholder="Room Name"
                        value={roomName}
                        onChange={(e) => setRoomName(e.target.value)}
                        style={inputStyle}
                    />
                    <input
                        type="password"
                        placeholder="Password (optional)"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        style={inputStyle}
                    />
                    <div style={{ display: 'flex', gap: '10px' }}>
                        <button onClick={handleCreateRoom} style={buttonStyle} disabled={isJoining}>
                            Create Room
                        </button>
                        <button onClick={handleJoinRoom} style={buttonStyle} disabled={isJoining}>
                            Join Room
                        </button>
                    </div>
                    <div style={errorStyle}>{error}</div>
                    <button onClick={onBack} style={{ ...buttonStyle, backgroundColor: '#666', marginTop: '20px' }}>
                        Back to Menu
                    </button>
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px' }}>
                    <h2>Room: {roomName}</h2>
                    <div>
                        <h3>Players ({players.length}/2):</h3>
                        {players.map((player, index) => (
                            <div key={index} style={{ margin: '10px', padding: '10px', backgroundColor: '#333', borderRadius: '5px' }}>
                                <div>{player.name}</div>
                                {player.role && (
                                    <div style={{ fontSize: '0.9em', color: '#4CAF50' }}>
                                        Playing as: {player.role === 'holmes' ? 'Sherlock Holmes 🕵️' : 'Dr. Watson 👨‍⚕️'}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                    {players.length === 2 && players.every(p => p.role) && (
                        <button onClick={handleStartGame} style={{ ...buttonStyle, fontSize: '1.2em', padding: '15px 30px' }}>
                            Start Mystery!
                        </button>
                    )}
                    {players.length < 2 && (
                        <div style={{ color: '#ffa500' }}>Waiting for another player...</div>
                    )}
                    <div style={errorStyle}>{error}</div>
                    <button onClick={onBack} style={{ ...buttonStyle, backgroundColor: '#666' }}>
                        Leave Room
                    </button>
                </div>
            )}
        </div>
    );
};

export default Lobby;

