import requests

r = requests.get('http://localhost:8000/api/threats')
data = r.json()

print(f"Total threats: {len(data)}")
for i, threat in enumerate(data[:5]):
    print(f"{i+1}. {threat['threat_type']} - {threat['severity']} - {threat['payload'][:50]}...")
