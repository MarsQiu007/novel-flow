"""Main entry point for the agent system"""

import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

def main():
    """Main function to run the agent system"""
    print("🤖 Novel Flow Agent System")
    print(f"Version: 0.1.0")
    print(f"API Key configured: {'Yes' if os.getenv('ALIBABA_BAILIAN_API_KEY') else 'No'}")
    print("Ready to create novels!")

if __name__ == "__main__":
    main()