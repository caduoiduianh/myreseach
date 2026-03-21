import { NextResponse } from 'next/server';
import http from 'http';
import connectDB from '@/lib/mongodb';
import Team from '@/models/Team';

export async function POST(req: Request) {
    try {
        const body = await req.json();
        
        // We only need the username (display name sent from frontend) and service.
        // We intentionally ignore the potentially incorrect 'containerName' sent by the frontend.
        const { username: frontendName, service } = body;

        if (!frontendName || !service) {
            return NextResponse.json({ error: "Missing required information (username, service)!" }, { status: 400 });
        }

        // 1. CONNECT TO DB AND RESOLVE THE VIRTUAL NAME TO THE REAL PHYSICAL USERNAME
        await connectDB();
        
        // Find the team in the DB (supports finding by either 'name' or 'username' to be safe)
        const team = await Team.findOne({
            $or: [{ username: frontendName }, { name: frontendName }]
        });

        if (!team) {
            return NextResponse.json({ error: `Team not found in database: ${frontendName}` }, { status: 404 });
        }

        // Extract the real base username (e.g., "team1")
        const realUsername = team.username; 
        
        // AUTOMATICALLY ASSEMBLE THE 100% ACCURATE CONTAINER NAME
        // Format: <team_username>_<service_name> (e.g., "team1_web")
        const correctContainerName = `${realUsername}_${service}`; 

        // 2. CALL DOCKER SOCKET TO RESTART THE CONTAINER
        const restartSuccess = await new Promise((resolve) => {
            const options = {
                socketPath: '/var/run/docker.sock',
                path: `/containers/${correctContainerName}/restart`,
                method: 'POST',
            };

            const clientReq = http.request(options, (res) => {
                if (res.statusCode === 204) {
                    resolve(true); // Successfully restarted
                } else {
                    console.error(`Docker API Error: ${res.statusCode} for container ${correctContainerName}`);
                    resolve(false);
                }
            });

            clientReq.on('error', (err) => {
                console.error("Error communicating with Docker Socket:", err);
                resolve(false);
            });

            clientReq.end();
        });

        if (!restartSuccess) {
            return NextResponse.json({ error: "Cannot restart the Container. Please notify the Host!" }, { status: 500 });
        }

        // 3. UPDATE PATCHING TIME IN MONGODB
        const currentTime = new Date();
        
        await Team.findOneAndUpdate(
            { username: realUsername }, // Ensure we update using the exact physical username
            { $set: { [`lastPatched.${service}`]: currentTime } },
            { new: true }
        );

        return NextResponse.json({ 
            success: true, 
            message: `System ${service.toUpperCase()} has restarted successfully!`,
            patchedTime: currentTime 
        }, { status: 200 });

    } catch (error: any) {
        console.error("Container Restart API Error:", error);
        return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
    }
}