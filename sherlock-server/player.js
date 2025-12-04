class Player {
    constructor(sockID, name) {
        this.sockID = sockID;
        this.name = name;
        this.role = null; // 'holmes' or 'watson'
    }

    getSock() {
        return this.sockID;
    }

    getName() {
        return this.name;
    }

    setRole(role) {
        this.role = role;
    }

    getRole() {
        return this.role;
    }
}

export default Player;

