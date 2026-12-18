import asyncio
import aiohttp

async def send_request(session, url, payload):
    async with session.post(url, json=payload) as response:
        return await response.text()

async def simulate_ddos(url, num_requests=100):
    payload = {"data": "A" * 6000}  # Large payload to simulate DDoS
    async with aiohttp.ClientSession() as session:
        tasks = [send_request(session, url, payload) for _ in range(num_requests)]
        responses = await asyncio.gather(*tasks)
        for i, resp in enumerate(responses):
            print(f"Response {i+1}: {resp}")

if __name__ == "__main__":
    target_url = "http://localhost:5000/api/monitor"
    asyncio.run(simulate_ddos(target_url, num_requests=50))
