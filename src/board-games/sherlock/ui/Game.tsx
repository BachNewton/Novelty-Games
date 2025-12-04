import { useState, useEffect } from 'react';
import { SherlockNetworking } from '../logic/SherlockNetworking';
import { GameData, Mystery, Clue, Location, Player } from '../data/GameData';

interface GameProps {
    networking: SherlockNetworking;
    onBack: () => void;
}

const Game: React.FC<GameProps> = ({ networking, onBack }) => {
    const [mystery, setMystery] = useState<Mystery | null>(null);
    const [locations, setLocations] = useState<Location[]>([]);
    const [foundClues, setFoundClues] = useState<Clue[]>([]);
    const [players, setPlayers] = useState<Player[]>([]);
    const [selectedLocation, setSelectedLocation] = useState<string | null>(null);
    const [solution, setSolution] = useState({ culprit: '', location: '', motive: '' });
    const [showSolutionForm, setShowSolutionForm] = useState(false);
    const [message, setMessage] = useState('');
    const [myRole, setMyRole] = useState<'holmes' | 'watson' | null>(null);

    useEffect(() => {
        networking.onGameStarted((data) => {
            setMystery(data.mystery);
            setLocations(data.locations);
            setFoundClues([]);
        });

        networking.onLocationInvestigated((data) => {
            if (data.clue) {
                setFoundClues(data.foundClues);
                setMessage(`You found: ${data.clue.description}\nHint: ${data.clue.hint}`);
            } else {
                setMessage('Nothing new found here.');
            }
        });

        networking.onSolutionResult((result) => {
            setMessage(result.message);
            if (result.correct) {
                setTimeout(() => {
                    alert('Congratulations! You solved the mystery!');
                }, 1000);
            }
        });

        networking.onRoomPlayers((newPlayers) => {
            setPlayers(newPlayers);
        });

        networking.onRolesAssigned((newPlayers) => {
            setPlayers(newPlayers);
            // Find my role
            const socketId = (networking as any).socketId || '';
            const me = newPlayers.find(p => p.id === socketId);
            if (me) {
                setMyRole(me.role);
            }
        });
    }, [networking]);

    const handleInvestigate = (locationId: string) => {
        setSelectedLocation(locationId);
        networking.investigateLocation(locationId);
    };

    const handleSubmitSolution = () => {
        if (!solution.culprit || !solution.location || !solution.motive) {
            setMessage('Please fill in all fields');
            return;
        }
        networking.submitSolution(solution);
    };

    const containerStyle: React.CSSProperties = {
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh',
        backgroundColor: '#1a1a1a',
        color: 'white',
        padding: '20px'
    };

    const headerStyle: React.CSSProperties = {
        textAlign: 'center',
        marginBottom: '20px'
    };

    const contentStyle: React.CSSProperties = {
        display: 'flex',
        gap: '20px',
        flex: 1
    };

    const leftPanelStyle: React.CSSProperties = {
        flex: 1,
        backgroundColor: '#2a2a2a',
        padding: '20px',
        borderRadius: '10px',
        maxWidth: '400px'
    };

    const rightPanelStyle: React.CSSProperties = {
        flex: 2,
        backgroundColor: '#2a2a2a',
        padding: '20px',
        borderRadius: '10px'
    };

    const locationButtonStyle: React.CSSProperties = {
        padding: '15px',
        margin: '10px 0',
        backgroundColor: '#4CAF50',
        color: 'white',
        border: 'none',
        borderRadius: '5px',
        cursor: 'pointer',
        fontSize: '1em',
        width: '100%',
        textAlign: 'left'
    };

    const clueCardStyle: React.CSSProperties = {
        backgroundColor: '#333',
        padding: '15px',
        margin: '10px 0',
        borderRadius: '5px',
        borderLeft: '4px solid #4CAF50'
    };

    const inputStyle: React.CSSProperties = {
        padding: '10px',
        margin: '5px 0',
        fontSize: '1em',
        borderRadius: '5px',
        border: '1px solid #ccc',
        width: '100%',
        backgroundColor: '#1a1a1a',
        color: 'white'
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

    if (!mystery) {
        return (
            <div style={containerStyle}>
                <div style={{ textAlign: 'center' }}>Loading mystery...</div>
            </div>
        );
    }

    return (
        <div style={containerStyle}>
            <div style={headerStyle}>
                <h1>🔍 {mystery.title}</h1>
                <p>{mystery.description}</p>
                <div style={{ marginTop: '10px' }}>
                    {myRole && (
                        <span style={{
                            padding: '5px 15px',
                            backgroundColor: myRole === 'holmes' ? '#8B4513' : '#4169E1',
                            borderRadius: '20px',
                            margin: '0 5px'
                        }}>
                            You are: {myRole === 'holmes' ? 'Sherlock Holmes 🕵️' : 'Dr. Watson 👨‍⚕️'}
                        </span>
                    )}
                </div>
            </div>

            <div style={contentStyle}>
                <div style={leftPanelStyle}>
                    <h2>Locations</h2>
                    {locations.map((location) => (
                        <button
                            key={location.id}
                            onClick={() => handleInvestigate(location.id)}
                            style={locationButtonStyle}
                        >
                            <div style={{ fontWeight: 'bold' }}>{location.name}</div>
                            <div style={{ fontSize: '0.9em', opacity: 0.8 }}>{location.description}</div>
                        </button>
                    ))}

                    <div style={{ marginTop: '20px' }}>
                        <button
                            onClick={() => setShowSolutionForm(!showSolutionForm)}
                            style={{ ...buttonStyle, backgroundColor: '#ff9800', width: '100%' }}
                        >
                            {showSolutionForm ? 'Hide' : 'Submit Solution'}
                        </button>
                    </div>

                    {showSolutionForm && (
                        <div style={{ marginTop: '20px', padding: '15px', backgroundColor: '#333', borderRadius: '5px' }}>
                            <h3>Submit Your Solution</h3>
                            <input
                                type="text"
                                placeholder="Culprit"
                                value={solution.culprit}
                                onChange={(e) => setSolution({ ...solution, culprit: e.target.value })}
                                style={inputStyle}
                            />
                            <input
                                type="text"
                                placeholder="Location"
                                value={solution.location}
                                onChange={(e) => setSolution({ ...solution, location: e.target.value })}
                                style={inputStyle}
                            />
                            <input
                                type="text"
                                placeholder="Motive"
                                value={solution.motive}
                                onChange={(e) => setSolution({ ...solution, motive: e.target.value })}
                                style={inputStyle}
                            />
                            <button onClick={handleSubmitSolution} style={{ ...buttonStyle, width: '100%' }}>
                                Submit
                            </button>
                        </div>
                    )}

                    <button onClick={onBack} style={{ ...buttonStyle, backgroundColor: '#666', width: '100%', marginTop: '20px' }}>
                        Leave Game
                    </button>
                </div>

                <div style={rightPanelStyle}>
                    <h2>Found Clues ({foundClues.length})</h2>
                    {foundClues.length === 0 ? (
                        <div style={{ opacity: 0.6, fontStyle: 'italic' }}>
                            No clues found yet. Investigate locations to find clues!
                        </div>
                    ) : (
                        foundClues.map((clue) => (
                            <div key={clue.id} style={clueCardStyle}>
                                <div style={{ fontWeight: 'bold', marginBottom: '5px' }}>
                                    Found at: {clue.location}
                                </div>
                                <div style={{ marginBottom: '10px' }}>{clue.description}</div>
                                <div style={{ fontSize: '0.9em', opacity: 0.8, fontStyle: 'italic' }}>
                                    💡 Hint: {clue.hint}
                                </div>
                            </div>
                        ))
                    )}

                    {message && (
                        <div style={{
                            marginTop: '20px',
                            padding: '15px',
                            backgroundColor: message.includes('Congratulations') ? '#4CAF50' : '#333',
                            borderRadius: '5px',
                            whiteSpace: 'pre-line'
                        }}>
                            {message}
                        </div>
                    )}

                    <div style={{ marginTop: '30px', padding: '15px', backgroundColor: '#333', borderRadius: '5px' }}>
                        <h3>Players</h3>
                        {players.map((player, index) => (
                            <div key={index} style={{ margin: '5px 0' }}>
                                {player.name} {player.role && `(${player.role === 'holmes' ? 'Holmes' : 'Watson'})`}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Game;

