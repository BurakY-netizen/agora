"""Buffer access is held only in this app session. Sending requires a reviewed payload."""
from datetime import datetime, timezone
import json
import secrets
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from workspace import StudioError


def query(token, document, variables=None):
    request=Request("https://api.buffer.com",data=json.dumps(dict(query=document,variables=variables or {})).encode(),
                    headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"})
    with urlopen(request,timeout=25) as response:
        result=json.load(response)
    if result.get("errors"):
        raise StudioError("bufferError", result["errors"][0]["message"])
    return result["data"]


class Publishing:
    def publicationText(self,flow,index):
        with self.lock:
            _,step,parents=self.inputs(flow,index)
            if step.get("action")!="buffer":
                raise StudioError("missing")
            drafts=[]
            for parent in parents:
                root=Path(parent["folder"]).resolve()
                file=(root/"publication"/"caption.txt").resolve()
                if root in file.parents and file.is_file() and file.stat().st_size<=100000:
                    drafts.append(file.read_text("utf-8",errors="replace"))
                else:
                    drafts.append(next((m["text"] for m in reversed(parent["messages"]) if m["role"]=="agent"),""))
            return "\n\n".join(drafts)

    def bufferChannels(self):
        with self.lock:
            return list(self.channels.values())

    def bufferConnect(self,token):
        token=token.strip()
        orgs=query(token,"{account{organizations{id name}}}")["account"]["organizations"]
        channels={}
        for org in orgs:
            rows=query(token,"query($id:OrganizationId!){channels(input:{organizationId:$id}){id displayName service}}",{"id":org["id"]})
            for channel in rows["channels"]:
                channels[channel["id"]]=dict(channel,organization=org["name"])
        if not channels:
            raise StudioError("noChannels")
        with self.lock:
            self.buffer_token,self.channels=token,channels
            self.approvals.clear()
        return list(channels.values())

    def bufferReview(self,flow,index,channel,text,due,media="",kind="text",delivery="automatic"):
        with self.lock:
            plan,step,parents=self.inputs(flow,index)
            if step.get("action")!="buffer" or str(index) in plan.get("deliveries",{}):
                raise StudioError("approvalNeeded")
            if channel not in self.channels or not self.buffer_token:
                raise StudioError("noChannels")
            draft=self._ops()["bufferMode"]=="draft"
            when=None
            try:
                when=datetime.fromisoformat(due.replace("Z","+00:00"))
                if when<=datetime.now(timezone.utc):
                    raise ValueError()
            except (ValueError,TypeError,AttributeError):
                if not draft:
                    raise StudioError("futureDate")
                when=None
            if not text.strip() or kind not in ("text","video","image") or delivery not in ("automatic","notification"):
                raise StudioError("empty")
            if draft:
                # Drafts only: Buffer keeps the post in Drafts until the owner moves it to the queue.
                payload=dict(text=text.strip(),channelId=channel,mode="addToQueue",schedulingType=delivery,saveToDraft=True,aiAssisted=True)
            else:
                payload=dict(text=text.strip(),channelId=channel,dueAt=when.isoformat(),mode="customScheduled",schedulingType=delivery,aiAssisted=True)
            service=self.channels[channel]["service"]
            if kind!="text":
                url=urlsplit(media.strip())
                if url.scheme!="https" or not url.hostname or url.username or url.password:
                    raise StudioError("mediaURL")
                payload["assets"]=[{kind:{"url":media.strip()}}]
            if service=="instagram":
                if kind=="text":
                    raise StudioError("mediaURL")
                payload["metadata"]={"instagram":{"type":"reel" if kind=="video" else "post","shouldShareToFeed":True}}
            ticket=secrets.token_urlsafe(24)
            revisions=[(p["id"],p["revision"]) for p in parents]
            self.approvals[ticket]=(flow,index,payload,revisions)
            return dict(ticket=ticket,payload=payload,channel=self.channels[channel])

    def bufferSend(self,ticket):
        with self.lock:
            review=self.approvals.pop(ticket,None)
            if not review:
                raise StudioError("reviewAgain")
            flow,index,payload,revisions=review
            plan,step,parents=self.inputs(flow,index)
            receipts=plan.setdefault("deliveries",{})
            key=str(index)
            if step.get("action")!="buffer" or key in receipts or revisions!=[(p["id"],p["revision"]) for p in parents]:
                raise StudioError("reviewAgain")
            token=self.buffer_token
            receipts[key]=dict(status="unconfirmed",channel=self.channels[payload["channelId"]]["displayName"],due=payload.get("dueAt",""),draft=bool(payload.get("saveToDraft")))
            self.save()
        try:
            result=query(token,"mutation($input:CreatePostInput!){createPost(input:$input){... on PostActionSuccess{post{id}} ... on MutationError{message}}}",{"input":payload})["createPost"]
            if result.get("message"):
                with self.lock:
                    del receipts[key]
                    self.save()
                raise StudioError("bufferError",result["message"])
            post_id=result["post"]["id"]
        except StudioError:
            raise
        except Exception as err:
            raise StudioError("checkQueue") from err
        with self.lock:
            receipts[key].update(status="draft" if receipts[key].get("draft") else "scheduled",post=post_id)
            self.save()
