import { NextResponse } from 'next/server';
import http from 'http';
import connectDB from '@/lib/mongodb';
import Team from '@/models/Team';

export async function POST(req: Request) {
    try {
        const body = await req.json();
        // Frontend sent to: { username: "team1", containerName: "team1_web", service: "web" }
        const { username, containerName, service } = body;

        if (!username || !containerName || !service) {
            return NextResponse.json({ error: "Missing information (username, containerName, service)!" }, { status: 400 });
        }

        // 1. Call RESTART DOCKER thourgh UNIX SOCKET
        const restartSuccess = await new Promise((resolve) => {
            const options = {
                socketPath: '/var/run/docker.sock',
                path: `/containers/${containerName}/restart`,
                method: 'POST',
            };

            const clientReq = http.request(options, (res) => {
                if (res.statusCode === 204) {
                    resolve(true); // success
                } else {
                    console.error(`Error Docker Engine API: ${res.statusCode}`);
                    resolve(false);
                }
            });

            clientReq.on('error', (err) => {
                console.error("Error communicate with Docker Socket:", err);
                resolve(false);
            });

            clientReq.end();
        });

        if (!restartSuccess) {
            return NextResponse.json({ error: "Cannot restart the Container. Please notify the Host!" }, { status: 500 });
        }

        // 2. Update time to MONGODB
        await connectDB();
        const currentTime = new Date();
        
        await Team.findOneAndUpdate(
            { username: username },
            { $set: { [`lastPatched.${service}`]: currentTime } },
            { new: true }
        );

        return NextResponse.json({ 
            success: true, 
            message: `System ${service.toUpperCase()} has restarted successfully!`,
            patchedTime: currentTime 
        }, { status: 200 });

    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}