// Only run on a fresh database in the MongoDB initialization container.
const adminHash = process.env.ADMIN_PASSWORD_HASH
const appPassword = process.env.MONGO_APP_PASSWORD
if (!/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/.test(adminHash || "") ||
    !/^[a-f0-9]{48}$/.test(appPassword || "")) {
  throw new Error("Missing or invalid installation credentials")
}
const dbName = "ctf-platform"
const platform = db.getSiblingDB(dbName)
if (platform.getCollectionNames().length || platform.getUser("ctf_app")) {
  throw new Error("Refusing to initialize an existing database")
}

// Create collections with validation
platform.createCollection("teams", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["name", "username", "password", "score", "flags"],
      properties: {
        name: {
          bsonType: "string",
          description: "Team name must be a string and is required",
        },
        username: {
          bsonType: "string",
          description: "Username must be a string and is required",
        },
        password: {
          bsonType: "string",
          description: "Password must be a string and is required",
        },
        score: {
          bsonType: "int",
          description: "Score must be an integer",
        },
        flags: {
          bsonType: "array",
          description: "Flags must be an array of strings",
        },
      },
    },
  },
})

platform.createCollection("flags", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["value", "owner", "submissions"],
      properties: {
        value: {
          bsonType: "string",
          description: "Flag value must be a string and is required",
        },
        owner: {
          bsonType: "string",
          description: "Owner team name must be a string and is required",
        },
        submissions: {
          bsonType: "array",
          description: "Submissions must be an array",
        },
      },
    },
  },
})

platform.createCollection("chatmessages", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["nickname", "message", "teamName"],
      properties: {
        nickname: {
          bsonType: "string",
          description: "Nickname must be a string and is required",
        },
        message: {
          bsonType: "string",
          description: "Message must be a string and is required",
        },
        teamName: {
          bsonType: "string",
          description: "Team name must be a string and is required",
        },
      },
    },
  },
})

platform.createCollection("admins", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["username", "password"],
      properties: {
        username: {
          bsonType: "string",
          description: "Username must be a string and is required",
        },
        password: {
          bsonType: "string",
          description: "Password must be a string and is required",
        },
      },
    },
  },
})

// Create indexes
platform.flags.createIndex({ matchId: 1, "submissions.teamId": 1 })
platform.chatmessages.createIndex({ createdAt: -1, _id: -1 })
platform.teams.createIndex({ name: 1 }, { unique: true })
platform.teams.createIndex({ username: 1 }, { unique: true })
platform.flags.createIndex({ value: 1 }, { unique: true })
platform.admins.createIndex({ username: 1 }, { unique: true })

platform.admins.insertOne({
  username: "admin",
  password: adminHash,
  createdAt: new Date(),
  updatedAt: new Date(),
})
platform.createUser({
  user: "ctf_app",
  pwd: appPassword,
  roles: [{ role: "readWrite", db: dbName }],
})
print("Database setup complete!")
